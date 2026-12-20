import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatSpeechError,
  getSpeechRecognitionConstructor,
  isSpeechRecognitionSupported,
  isSpeechSynthesisSupported,
  pickPreferredEnglishVoice,
  stripMarkdownForSpeech,
} from './speech';

test('stripMarkdownForSpeech converts markdown headings, lists, and emphasis into clean spoken prose', () => {
  const input = [
    'Did you mean **Avengers: Endgame**?',
    '',
    '### Cast & Characters',
    '- **Robert Downey Jr.** as *Iron Man*',
    '- **Chris Evans** as Captain America',
    '',
    '1. Directed by Anthony and Joe Russo',
  ].join('\n');

  const spoken = stripMarkdownForSpeech(input);
  assert.ok(!spoken.includes('*'), 'should strip all asterisks');
  assert.ok(!spoken.includes('#'), 'should strip heading hashes');
  assert.ok(spoken.includes('Avengers: Endgame'));
  assert.ok(spoken.includes('Robert Downey Jr. as Iron Man'));
  assert.ok(spoken.includes('Directed by Anthony and Joe Russo'));
});

test('stripMarkdownForSpeech removes links and code backticks cleanly', () => {
  const spoken = stripMarkdownForSpeech('Check out [Inception](https://example.com) and `Interstellar`.');
  assert.equal(spoken, 'Check out Inception and Interstellar.');
});

test('getSpeechRecognitionConstructor supports standard and webkit-prefixed APIs', () => {
  class FakeRecognition {}
  const fakeCtor = FakeRecognition as unknown as NonNullable<
    ReturnType<typeof getSpeechRecognitionConstructor>
  >;
  assert.equal(getSpeechRecognitionConstructor({ SpeechRecognition: fakeCtor }), fakeCtor);
  assert.equal(getSpeechRecognitionConstructor({ webkitSpeechRecognition: fakeCtor }), fakeCtor);
  assert.equal(isSpeechRecognitionSupported({}), false);
});

test('isSpeechSynthesisSupported checks both speechSynthesis and SpeechSynthesisUtterance', () => {
  assert.equal(isSpeechSynthesisSupported({}), false);
  assert.equal(
    isSpeechSynthesisSupported({
      speechSynthesis: {} as SpeechSynthesis,
      SpeechSynthesisUtterance: class {} as unknown as typeof SpeechSynthesisUtterance,
    }),
    true
  );
});

test('formatSpeechError returns friendly messages and ignores silent aborts', () => {
  assert.ok(formatSpeechError('not-allowed').toLowerCase().includes('microphone'));
  assert.ok(formatSpeechError('no-speech').toLowerCase().includes('no speech'));
  assert.equal(formatSpeechError('aborted'), '');
});

test('pickPreferredEnglishVoice selects natural English voice over non-English options', () => {
  const voices = [
    { name: 'French Voice', lang: 'fr-FR' },
    { name: 'Basic English', lang: 'en-GB' },
    { name: 'Google US English', lang: 'en-US' },
    { name: 'Microsoft Aria Online (Natural)', lang: 'en-US' },
  ];
  const chosen = pickPreferredEnglishVoice(voices);
  assert.equal(chosen?.name, 'Microsoft Aria Online (Natural)');
});
