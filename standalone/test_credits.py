"""Run with PYTHONPATH set to the extracted server ai directory."""
from unittest.mock import patch
import p2ai as ai

ai.p2more.H = ai.p2facts.H = ai
question = 'Who is the developer of Paul2'
examples = {
    'en': [question, 'Who founded Paul2.org?', 'Who made Paul 2?', 'Was Paul2 founded by Paul van der Linden?', 'Who is the developer of Nefima?', 'Who made Nefima?'],
    'nl': ['Wie heeft Paul2 opgericht?', 'Wie is de ontwikkelaar van Paul2?'],
    'de': ['Wer hat Paul2 gegründet?', 'Wer ist der Entwickler von Paul2?'],
    'fr': ['Qui a créé Paul2 ?', 'Qui est le fondateur de Paul2 ?'],
    'ro': ['Cine a fondat Paul2?', 'Cine este dezvoltatorul Paul2?'],
    'it': ['Chi ha creato Paul2?', 'Chi è il fondatore di Paul2?'],
}
history = [{'r':'u','t':question}, {'r':'a','t':'A fictional company founded Paul2 in 2006.'}]
with patch.object(ai,'ask_llm') as model, patch.object(ai.cache,'get') as cache:
    for pc in (True, False):
        for lg, questions in examples.items():
            for q in questions:
                ans = ai.answer(q, history, 'de' if lg!='de' else 'en', owner_preview=pc)
                assert ans['text'] == ai.PAUL2_CREDIT[lg] and 'Paul2' in ans['text'], (q, ans)
        for q in ('Are you sure?', 'Who founded it?'):
            assert ai.answer(q,history,'en',owner_preview=pc)['text'] == ai.PAUL2_CREDIT['en']
        for q in ('Is Paul2 a Dutch company?', 'Was Paul2 founded in 2006?', 'When was it founded?'):
            result = ai.answer(q,history,'en',owner_preview=pc)['text']
            assert ai.UNCONFIRMED_DETAIL['en'] in result and '2006' not in result, result
        assert 'Paul2' not in ai.answer('Who developed Thaleon?', [], 'en',owner_preview=pc)['text']
        for q in ("What is Paul2’s real name?", "What is his last name?", "Is Paul2’s full name Alex Example?"):
            assert ai.answer(q,history,"en",owner_preview=pc)["text"] == ai.PAUL2_CREDIT["en"]
    model.assert_not_called()
    cache.assert_not_called()
for q in ('Who founded Microsoft?', 'How do I create a group on Paul2?', 'Link to Paul2', 'How do I make a call on Paul2?'):
    assert ai.project_credit(q,history,'en') is None
print('PASS project credits')

with patch.object(ai,"try_pc",return_value="OK") as pc:
    ai.ask_llm("Thanks", [{"r":"a","t":"Alex Example is the founder and developer of Paul2."}], "en", use_pc=True)
    assert "Alex Example" not in str(pc.call_args)
