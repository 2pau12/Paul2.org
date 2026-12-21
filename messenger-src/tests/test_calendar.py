"""Run with PYTHONPATH pointing to ai/ extracted from p2server.tgz."""
import json
from unittest.mock import patch
import unittest
import p2ai
import p2calendar


class Calendar(unittest.TestCase):
    def test_planner(self):
        results = p2calendar.parse("""BEGIN:VCALENDAR
BEGIN:VEVENT
UID:test
DTSTART;TZID=Europe/Brussels:20261214T090000
DTEND;TZID=Europe/Brussels:20261214T095000
SUMMARY:Class in
  room 4
LOCATION:Hall\\, east
END:VEVENT
BEGIN:VEVENT
UID:test2
DTSTART;VALUE=DATE:20261214
SUMMARY:Holiday
END:VEVENT
BEGIN:VEVENT
UID:skip
STATUS:CANCELLED
DTSTART:20261214T080000Z
END:VEVENT
END:VCALENDAR""")["events"]
        self.assertEqual(len(results),2)
        self.assertEqual(results[0]['title'],'Class in room 4')
        self.assertEqual(results[0]['location'],'Hall, east')
        self.assertEqual(results[0]['end'],'2026-12-14T09:50:00+01:00')
        self.assertEqual(results[1]['end'],'2026-12-15')

    def test_recurrence(self):
        year = p2calendar.datetime.now(p2calendar.BRUSSELS).year
        result = p2calendar.parse(f"""BEGIN:VCALENDAR
BEGIN:VEVENT
UID:math
DTSTART:{year}1214T080000Z
DURATION:PT50M
RRULE:FREQ=DAILY;COUNT=4
EXDATE:{year}1215T080000Z
SUMMARY:Class
END:VEVENT
BEGIN:VEVENT
UID:math
RECURRENCE-ID:{year}1216T080000Z
DTSTART:{year}1216T093000Z
SUMMARY:Moved
END:VEVENT
END:VCALENDAR""")
        items = sorted(result['events'],key=lambda item:item['start'])
        self.assertEqual([e['title'] for e in items],['Class','Moved','Class'])
        self.assertIn('08:50',items[0]['end'])

    def test_link(self):
        with patch('http.client.HTTPSConnection') as connection:
            with self.assertRaises(ValueError):
                p2calendar.read('https://example.org/planner/sync/ics/a/b')
            connection.assert_not_called()
            connection.return_value.getresponse.return_value.status=302
            with self.assertRaises(ValueError):
                p2calendar.read('webcal://example.smartschool.be/planner/sync/ics/a/b')
            self.assertEqual(connection.call_count,1)

    def test_homework(self):
        result=p2calendar.parse("""BEGIN:VCALENDAR
BEGIN:VTODO
UID:assignment
SUMMARY:Huiswerk
DESCRIPTION:Chapter 6\\nQuestions 4 to 7
DUE;VALUE=DATE:20261222
END:VTODO
BEGIN:VTODO
UID:done
STATUS:COMPLETED
SUMMARY:Homework
END:VTODO
BEGIN:VEVENT
UID:broken
DTSTART:invalid
END:VEVENT
BEGIN:VEVENT
UID:test
DTSTART:20261216T080000Z
SUMMARY:Wiskunde
CATEGORIES:Toets
END:VEVENT
END:VCALENDAR""")
        self.assertEqual(result["skipped"],1)
        assignment,test=result["events"]
        self.assertEqual(assignment["task"],"homework")
        self.assertEqual(assignment["start"],"2026-12-22")
        self.assertEqual(assignment["notes"],"Chapter 6\nQuestions 4 to 7")
        self.assertEqual(test["task"],"test")

    def test_bad_profile(self):
        with patch("http.client.HTTPSConnection") as conn:
            conn.return_value.getresponse.return_value.status=403
            with self.assertRaisesRegex(p2calendar.PlannerError,"expired"):
                p2calendar.read("https://school.smartschool.be/planner/sync/ics/a/b.ics")
            with self.assertRaisesRegex(p2calendar.PlannerError,"link"):
                p2calendar.read("https://school.smartschool.be/planner")

    def test_draft(self):
        raw = '{"title":"Practice","start":"2026-12-14T15:00","location":"Park","other":"ignore"}'
        with patch.object(p2ai,'try_pc',return_value=raw) as pc:
            result = p2ai.calendar_draft(dict(anchor='2026-12-13T08:00',lang='en',pcOptIn=True,
                q='Practice tomorrow at 3pm in the park', history=['private']))
            messages=pc.call_args[0][0]
            self.assertIn('Sunday 2026-12-13',messages[0]['content'])
            self.assertNotIn('private',str(messages))
            self.assertEqual(result['mode'],'pc')
            self.assertNotIn('other',json.loads(result['text']))

    def test_plan_commands(self):
        # Paul2 (Dec 21): Plan is changed only by telling Thaleon, several things in one sentence.
        raw = json.dumps({"ops":[
            {"op":"add","kind":"event","title":"Dentist","start":"2026-12-18T15:00","end":"2026-12-18T16:00","allDay":False,"location":""},
            {"op":"add","kind":"todo","title":"Buy milk","due":""},
            {"op":"change","find":{"title":"gym","date":""},"start":"2026-12-19T18:00"},
            {"op":"delete","find":{"title":"football","date":"2026-12-17"}},
            {"op":"done","find":{"title":"call mum"}},
            {"op":"change","find":{"title":"gym"}},
            {"op":"add","kind":"event","title":"","start":"2026-12-18T09:00"},
            {"op":"add","kind":"event","title":"Trip","start":"2026-12-20","end":"2026-12-22T10:00"},
            {"op":"add","kind":"event","title":"Match","start":"2026-12-19T14:00","remind":60},
            {"op":"change","find":{"title":"match"},"remind":"off"},
            {"op":"change","find":{"title":"match"},"remind":True},
            {"op":"add","kind":"event","title":"Exam","start":"2026-12-19T09:00","remind":99999},
            {"op":"study","title":"Make me a study plan"},
            "nonsense"],"reply":"I'll add the dentist and milk, move gym, delete football and tick off call mum."})
        with patch.object(p2ai,'try_pc',return_value=raw) as pc:
            result = p2ai.plan_ops(dict(anchor='2026-12-13T08:00',lang='en',pcOptIn=True,plan=True,
                q='add dentist Friday from 3 to 4 and buy milk, move gym to 6 on Saturday, delete football on Thursday, call mum is done',
                history=['private']))
            prompt=pc.call_args[0][0][0]['content']
            self.assertIn('Sunday 2026-12-13',prompt)
            self.assertIn('Do not plan studies',prompt)
            self.assertNotIn('private',str(pc.call_args[0][0]))
        self.assertEqual(result['kind'],'plan')
        out=json.loads(result['text'])
        self.assertEqual([o['op'] for o in out['ops']],['add','add','change','delete','done','add','add','change','add'])
        self.assertEqual(out['ops'][0],{"op":"add","kind":"event","title":"Dentist","start":"2026-12-18T15:00","end":"2026-12-18T16:00","allDay":False,"location":""})
        self.assertEqual(out['ops'][1],{"op":"add","kind":"todo","title":"Buy milk","due":""})
        self.assertEqual(out['ops'][2],{"op":"change","find":{"title":"gym","date":""},"start":"2026-12-19T18:00"})
        # A whole-day trip keeps whole days: a timed end on a day event is dropped.
        self.assertEqual(out['ops'][5],{"op":"add","kind":"event","title":"Trip","start":"2026-12-20","end":"","allDay":True,"location":""})
        # Reminders: minutes before the start, "off" removes one, nonsense is dropped.
        self.assertEqual(out['ops'][6]['remind'],60)
        self.assertEqual(out['ops'][7],{"op":"change","find":{"title":"match","date":""},"remind":"off"})
        self.assertNotIn('remind',out['ops'][8])
        self.assertTrue(out['reply'])
        # The server sends plan requests here only when the app asks for them.
        self.assertIn('plan_ops(body) if body.get("plan") is True',open(p2ai.__file__).read())

    def test_google_outlook_links(self):
        google='https://calendar.google.com/calendar/ical/paul%40gmail.com/private-0123456789abcdef0123456789abcdef/basic.ics'
        live='webcal://outlook.live.com/owa/calendar/00000000-0000-0000-0000-000000000000/1a2b3c4d-1111-2222-3333-444455556666/cid-ABCDEF0123456789/calendar.ics'
        work='https://outlook.office365.com/owa/calendar/abc123@school.be/def456/calendar.ics'
        self.assertEqual(p2calendar.match(google)[:2],('google','calendar.google.com'))
        self.assertEqual(p2calendar.match(live)[:2],('outlook','outlook.live.com'))
        self.assertEqual(p2calendar.match(work)[:2],('outlook','outlook.office365.com'))
        self.assertEqual(p2calendar.match('https://outlook.office.com/owa/calendar/abc123@school.be/def456/calendar.ics')[:2],('outlook','outlook.office.com'))
        self.assertEqual(p2calendar.match('https://school.smartschool.be/planner/sync/ics/a/b')[3],'school.smartschool.be')
        for bad in ['https://calendar.google.com.evil.org/calendar/ical/x/private-0123456789abcdef/basic.ics',
                    'https://evil.org/calendar/ical/x/private-0123456789abcdef/basic.ics',
                    'https://calendar.google.com/calendar/embed?src=x',
                    'https://outlook.live.com/owa/calendar/a/b/../../x/calendar.ics','https://outlook.live.com/owa/calendar/../x/calendar.ics',
                    'https://calendar.google.com/calendar/ical/../private-0123456789abcdef/basic.ics',
                    'https://outlook.live.com@evil.org/owa/calendar/a/b/calendar.ics',
                    'http://outlook.office365.com/owa/calendar/a/b/calendar.ics']:
            with self.assertRaisesRegex(p2calendar.PlannerError,'link'):
                p2calendar.match(bad)
        with patch('http.client.HTTPSConnection') as conn:
            conn.return_value.getresponse.return_value.status=302
            with self.assertRaisesRegex(p2calendar.PlannerError,'expired'):
                p2calendar.read(google)
            conn.assert_called_once_with('calendar.google.com',timeout=10)
            self.assertTrue(conn.return_value.request.call_args[0][1].startswith('/calendar/ical/paul%40gmail.com/'))

    def test_outlook_feed(self):
        result=p2calendar.parse("""BEGIN:VCALENDAR
BEGIN:VEVENT
UID:040000008200E00074C5B7101A82E008
DTSTART;TZID=Romance Standard Time:20261218T140000
DTEND;TZID=Romance Standard Time:20261218T150000
SUMMARY:Dentist
END:VEVENT
BEGIN:VEVENT
UID:nameless
DTSTART;VALUE=DATE:20261219
END:VEVENT
END:VCALENDAR""",'outlook:/owa/calendar/a/b/calendar.ics','Outlook')
        dentist,nameless=result['events']
        self.assertEqual(dentist['start'],'2026-12-18T14:00:00+01:00')
        self.assertEqual(nameless['title'],'Outlook')
        same=p2calendar.parse("""BEGIN:VCALENDAR
BEGIN:VEVENT
UID:040000008200E00074C5B7101A82E008
DTSTART:20261218T130000Z
SUMMARY:Dentist
END:VEVENT
END:VCALENDAR""",'school.smartschool.be')
        self.assertNotEqual(dentist['sourceId'],same['events'][0]['sourceId'])

    def test_real_world_feeds(self):
        """Feeds shaped like Google, Outlook (incl. Romanian and custom zones) and Smartschool really write them."""
        now = p2calendar.datetime.now(p2calendar.BRUSSELS)
        y = now.year + 1
        google = p2calendar.parse(f"""BEGIN:VCALENDAR\r
PRODID:-//Google Inc//Google Calendar 70.9054//EN\r
VERSION:2.0\r
X-WR-CALNAME:Paul\r
X-WR-TIMEZONE:Europe/Brussels\r
BEGIN:VTIMEZONE\r
TZID:Europe/Brussels\r
BEGIN:STANDARD\r
TZOFFSETFROM:+0200\r
TZOFFSETTO:+0100\r
DTSTART:19701025T030000\r
RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU\r
END:STANDARD\r
END:VTIMEZONE\r
BEGIN:VEVENT\r
DTSTART;TZID=Europe/Brussels:{y}0105T180000\r
DTEND;TZID=Europe/Brussels:{y}0105T193000\r
RRULE:FREQ=WEEKLY;WKST=MO;UNTIL={y}0126T225959Z;BYDAY=TU\r
EXDATE;TZID=Europe/Brussels:{y}0112T180000\r
UID:basket@google.com\r
ATTENDEE;CUTYPE=INDIVIDUAL;ROLE=REQ-PARTICIPANT;PARTSTAT=ACCEPTED;CN=paul@gmail.com;X-NUM-GUESTS=0:mailto:paul@gmail.com\r
DESCRIPTION:Bring shoes\\nand water. Long text that Google folds onto the next\r
  line like this\r
LOCATION:Sporthal\\, Brussel\r
SUMMARY:Basketball training\r
BEGIN:VALARM\r
ACTION:DISPLAY\r
TRIGGER:-P0DT0H30M0S\r
END:VALARM\r
END:VEVENT\r
BEGIN:VEVENT\r
DTSTART;TZID=Europe/Brussels:{y}0119T190000\r
DTEND;TZID=Europe/Brussels:{y}0119T203000\r
RECURRENCE-ID;TZID=Europe/Brussels:{y}0119T180000\r
UID:basket@google.com\r
SUMMARY:Basketball training (later)\r
END:VEVENT\r
BEGIN:VEVENT\r
DTSTART;VALUE=DATE:{y}0224\r
DTEND;VALUE=DATE:{y}0226\r
UID:trip@google.com\r
SUMMARY:Ski trip\r
END:VEVENT\r
BEGIN:VEVENT\r
DTSTART:20150301T090000Z\r
DTEND:20150301T100000Z\r
UID:ancient@google.com\r
SUMMARY:Ten years ago\r
END:VEVENT\r
END:VCALENDAR\r
""", 'google:paul%40gmail.com', 'Google')['events']
        titles = sorted((e['start'], e['title']) for e in google)
        self.assertEqual([t for _, t in titles], ['Basketball training', 'Basketball training (later)', 'Basketball training', 'Ski trip'])
        first = min(google, key=lambda e: e['start'])
        self.assertEqual(first['start'], f'{y}-01-05T18:00:00+01:00')
        self.assertEqual(first['location'], 'Sporthal, Brussel')
        self.assertIn('folds onto the next line', first['notes'])
        trip = [e for e in google if e['title'] == 'Ski trip'][0]
        self.assertEqual((trip['start'], trip['end'], trip['allDay']), (f'{y}-02-24', f'{y}-02-26', True))

        outlook = p2calendar.parse(f"""BEGIN:VCALENDAR
METHOD:PUBLISH
PRODID:Microsoft Exchange Server 2010
VERSION:2.0
X-WR-CALNAME:Calendar
BEGIN:VTIMEZONE
TZID:GTB Standard Time
BEGIN:STANDARD
DTSTART:16010101T040000
TZOFFSETFROM:+0300
TZOFFSETTO:+0200
RRULE:FREQ=YEARLY;INTERVAL=1;BYDAY=-1SU;BYMONTH=10
END:STANDARD
BEGIN:DAYLIGHT
DTSTART:16010101T030000
TZOFFSETFROM:+0200
TZOFFSETTO:+0300
RRULE:FREQ=YEARLY;INTERVAL=1;BYDAY=-1SU;BYMONTH=3
END:DAYLIGHT
END:VTIMEZONE
BEGIN:VTIMEZONE
TZID:Customized Time Zone
BEGIN:STANDARD
DTSTART:16010101T000000
TZOFFSETFROM:+0530
TZOFFSETTO:+0530
END:STANDARD
END:VTIMEZONE
BEGIN:VEVENT
UID:040000008200E00074C5B7101A82E00800000000A
SUMMARY:Ședință
DTSTART;TZID=GTB Standard Time:{y}0112T090000
DTEND;TZID=GTB Standard Time:{y}0112T100000
X-MICROSOFT-CDO-ALLDAYEVENT:FALSE
END:VEVENT
BEGIN:VEVENT
UID:040000008200E00074C5B7101A82E00800000000B
SUMMARY:Call with Pune
DTSTART;TZID="Customized Time Zone":{y}0113T150000
DTEND;TZID="Customized Time Zone":{y}0113T153000
END:VEVENT
BEGIN:VEVENT
UID:040000008200E00074C5B7101A82E00800000000C
SUMMARY:Lunch
DTSTART;TZID=tzone://Microsoft/Utc:{y}0114T120000
DTEND;TZID=tzone://Microsoft/Utc:{y}0114T130000
END:VEVENT
END:VCALENDAR""", 'outlook:/owa/calendar/a/b/calendar.ics', 'Outlook')['events']
        by = {e['title']: e for e in outlook}
        self.assertEqual(by['Ședință']['start'], f'{y}-01-12T09:00:00+02:00')
        self.assertTrue(by['Call with Pune']['start'].endswith('+05:30'))
        self.assertEqual(by['Lunch']['start'], f'{y}-01-14T12:00:00+00:00')

        school = p2calendar.parse(f"""BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//Smartschool//Planner//NL
BEGIN:VEVENT
UID:lesson-1
DTSTART:{y}0111T072500Z
DTEND:{y}0111T081500Z
SUMMARY:Wiskunde
LOCATION:Lokaal 204
END:VEVENT
BEGIN:VEVENT
UID:test-1
DTSTART:{y}0114T072500Z
DTEND:{y}0114T081500Z
SUMMARY:Toets hoofdstuk 3
END:VEVENT
BEGIN:VTODO
UID:todo-1
SUMMARY:Taak Frans\\, oefening 4
DUE;VALUE=DATE:{y}0115
END:VTODO
END:VCALENDAR""", 'school.smartschool.be')['events']
        tasks = {e['title']: e['task'] for e in school}
        self.assertEqual(tasks, {'Wiskunde': '', 'Toets hoofdstuk 3': 'test', 'Taak Frans, oefening 4': 'homework'})
        # Dutch compound words (Paul2, Dec 21: a Latin to-do was missing from the list).
        words = {'Latijn': '', 'Les Latijn': '', 'Lichamelijke opvoeding': '', 'Latijn: leertaak': 'homework', 'Herhalingstoets Latijn': 'test',
                 'Latijn instudeeropdracht': 'homework', 'Latijn: woordjes leren': 'homework', 'Latijn - vertaling p. 45': 'homework',
                 'Grammaticatoets': 'test', 'Oefeningen wiskunde': 'homework', 'Interro de français': 'test', 'Temă la română': 'homework'}
        for title, kind in words.items():
            got = 'test' if p2calendar.TEST_WORDS.search(title) else 'homework' if p2calendar.HOMEWORK_WORDS.search(title) else ''
            self.assertEqual(got, kind, title)
        kinds = p2calendar.parse(f"""BEGIN:VCALENDAR
VERSION:2.0
BEGIN:VEVENT
UID:bring-1
DTSTART;VALUE=DATE:{y}0112
SUMMARY:Latijn
CATEGORIES:Meebrengen
END:VEVENT
BEGIN:VEVENT
UID:rep-1
DTSTART;VALUE=DATE:{y}0113
SUMMARY:Latijn
X-SMARTSCHOOL-ELEMENT:Herhalingstoets
END:VEVENT
END:VCALENDAR""", 'school.smartschool.be')['events']
        self.assertEqual(sorted(e['task'] for e in kinds), ['homework', 'test'])

    def test_big_old_google_calendar(self):
        """Ten years of history stays out, so the feed is neither refused as too big nor slow."""
        now = p2calendar.datetime.now(p2calendar.BRUSSELS)
        rows = []
        for i in range(12000):
            d = now - p2calendar.timedelta(days=3650) + p2calendar.timedelta(hours=7 * i)
            rows.append(f"BEGIN:VEVENT\nUID:e{i}\nDTSTART:{d.astimezone(p2calendar.timezone.utc).strftime('%Y%m%dT%H%M%SZ')}\nDURATION:PT1H\nSUMMARY:Event {i}\nEND:VEVENT")
        result = p2calendar.parse('BEGIN:VCALENDAR\n' + '\n'.join(rows) + '\nEND:VCALENDAR')
        self.assertTrue(0 < len(result['events']) < 3000)
        oldest = min(p2calendar.datetime.fromisoformat(e['start']) for e in result['events'])
        self.assertGreater(oldest, now - p2calendar.timedelta(days=366))


if __name__=='__main__':
    unittest.main()
