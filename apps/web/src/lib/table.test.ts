import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gridToTable } from './table.ts';

test('gridToTable: header detection, dates, numbers, blanks, duplicates', () => {
  const t = gridToTable([
    [null, null],
    ['Name', ' Date ', null, 'Score', 'Name', 'OK'],
    ['Ama', new Date(Date.UTC(2001, 2, 9)), 'ignored', 4, 'x', true],
    [null, '', null, null, null, null],
    ['Kofi', '15/11/2000', null, '3.5', null, false],
  ]);
  assert.deepEqual(t.columns, ['Name', 'Date', 'Score', 'Name (2)', 'OK']);
  assert.deepEqual(t.rows, [
    { Name: 'Ama', Date: '2001-03-09', Score: '4', 'Name (2)': 'x', OK: 'TRUE' },
    { Name: 'Kofi', Date: '15/11/2000', Score: '3.5', 'Name (2)': '', OK: 'FALSE' },
  ]);
  assert.deepEqual(t.rowNumbers, [3, 5]);
});

test('gridToTable: empty sheet', () => {
  assert.deepEqual(gridToTable([[null], []]), { columns: [], rows: [], rowNumbers: [] });
});
