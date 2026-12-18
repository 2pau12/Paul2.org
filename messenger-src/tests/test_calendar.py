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

    def test_google_outlook_links(self):
        google='https://calendar.google.com/calendar/ical/paul%40gmail.com/private-0123456789abcdef0123456789abcdef/basic.ics'
        live='webcal://outlook.live.com/owa/calendar/00000000-0000-0000-0000-000000000000/1a2b3c4d-1111-2222-3333-444455556666/cid-ABCDEF0123456789/calendar.ics'
        work='https://outlook.office365.com/owa/calendar/abc123@school.be/def456/calendar.ics'
        self.assertEqual(p2calendar.match(google)[:2],('google','calendar.google.com'))
        self.assertEqual(p2calendar.match(live)[:2],('outlook','outlook.live.com'))
        self.assertEqual(p2calendar.match(work)[:2],('outlook','outlook.office365.com'))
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


if __name__=='__main__':
    unittest.main()
