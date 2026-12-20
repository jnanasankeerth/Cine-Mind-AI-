import test from 'node:test';
import assert from 'node:assert/strict';
import { CURATED_ENGLISH_MOVIES } from './movieCatalog';
import {
  correctCommonTerms,
  detectSpoilerIntent,
  filterCatalogMovies,
  matchMoviesInQuery,
  matchPersonInQuery,
  ratioSimilarity,
} from './fuzzy';

test('correctCommonTerms repairs common movie query typos', () => {
  const { correctedText, termCorrections } = correctCommonTerms('Recomand me a suspence movie');
  assert.equal(correctedText, 'Recommend me a suspense movie');
  assert.equal(termCorrections.length, 2);
});

test('matchMoviesInQuery resolves misspelled movie title "Avngers Endgam"', () => {
  const result = matchMoviesInQuery('Tell me about Avngers Endgam', CURATED_ENGLISH_MOVIES);
  assert.ok(result.matches.length >= 1);
  assert.equal(result.matches[0].movie.title, 'Avengers: Endgame');
  assert.equal(result.ambiguous, false);
  assert.equal(result.corrections[0].corrected, 'Avengers: Endgame');
});

test('matchMoviesInQuery resolves misspelled movie title "Inseptiom"', () => {
  const result = matchMoviesInQuery('Who acted in Inseptiom?', CURATED_ENGLISH_MOVIES);
  assert.ok(result.matches.length >= 1);
  assert.equal(result.matches[0].movie.title, 'Inception');
  assert.equal(result.ambiguous, false);
});

test('matchMoviesInQuery flags ambiguous franchise prefix "Tell me about Avatar"', () => {
  const result = matchMoviesInQuery('Tell me about Avatar', CURATED_ENGLISH_MOVIES);
  assert.ok(result.matches.length >= 2);
  assert.equal(result.ambiguous, true);
  assert.ok(result.corrections[0].ambiguousCandidates);
  assert.ok(result.corrections[0].ambiguousCandidates!.length >= 2);
});

test('matchPersonInQuery corrects misspelled director names', () => {
  const match = matchPersonInQuery('Best Cristopher Nolen movies', CURATED_ENGLISH_MOVIES);
  assert.ok(match);
  assert.equal(match!.name, 'Christopher Nolan');
  assert.equal(match!.kind, 'director');
});

test('filterCatalogMovies supports fuzzy title search, genre, and year filters', () => {
  const byFuzzy = filterCatalogMovies(CURATED_ENGLISH_MOVIES, { query: 'Inseptiom' });
  assert.ok(byFuzzy.some((m) => m.title === 'Inception'));

  const byGenre = filterCatalogMovies(CURATED_ENGLISH_MOVIES, { genre: 'Science Fiction', year: '2014' });
  assert.ok(byGenre.some((m) => m.title === 'Interstellar'));
});

test('detectSpoilerIntent flags ending and twist questions', () => {
  assert.equal(detectSpoilerIntent('Explain the ending of Inception'), true);
  assert.equal(detectSpoilerIntent('Who directed Interstellar?'), false);
});

test('ratioSimilarity returns 100 for identical strings and high scores for close typos', () => {
  assert.equal(ratioSimilarity('Interstellar', 'interstellar'), 100);
  assert.ok(ratioSimilarity('Inseptiom', 'Inception') >= 75);
});
