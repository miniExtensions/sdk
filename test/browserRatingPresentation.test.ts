import assert from 'node:assert/strict';
import { it } from 'node:test';
import {
    ratingColors as starterColors,
    ratingPaths as starterPaths,
} from '../examples/browser/src/ratingPresentation.js';
import { ratingColors, ratingPaths } from '../src/react/ratingPresentation.js';

it('keeps the standalone starter Rating palette and paths equal to the SDK', () => {
    assert.deepEqual(starterPaths, ratingPaths);
    assert.deepEqual(starterColors, ratingColors);
});
