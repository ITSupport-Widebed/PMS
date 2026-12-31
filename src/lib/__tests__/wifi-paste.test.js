import { describe, it, expect } from 'vitest';
import { cells, readRows, unitFinder, planOf, applyPlan, cutShort } from '../wifi-paste.js';
import { blankPage } from '../guest-page.js';

const HEAD = 'Property Name\tUnit Number\tMailbox passcode\tWiFi Username\tWiFi Passcode';
describe('pasted cells', () => {
  it('keeps odd passwords and reads a cell with a line break', () => {
    expect(cells('a\t"quote\r\nc\td')).toEqual([['a', '"quote'], ['c', 'd']]);
    expect(cells('a\t"quote"\tb')).toEqual([['a', '"quote"', 'b']]);
    expect(cells('"two\nlines"\tb\r\nc\td\r\n')).toEqual([['two\nlines', 'b'], ['c', 'd']]);
  });
  it('finds the columns by their header and never takes the mailbox code', () => {
    const { rows, error } = readRows(`${HEAD}\nCove\tC-1\tbox-1\tNet\tpw-1\n\nCove\tC-2\tbox-2\t-\t-\nCove\tC-3\t\tNo Internet\tNo Internet`);
    expect(error).toBe(''); expect(rows.map(r => [r.unit, r.name, r.password, r.noWifi])).toEqual([['C-1', 'Net', 'pw-1', false], ['C-2', '', '', false], ['C-3', '', '', true]]);
    expect(JSON.stringify(rows)).not.toContain('box-');
  });
  it('reads four columns without a header, and asks for it otherwise', () => {
    expect(readRows('Cove\tC-1\tNet\tpw').rows[0]).toMatchObject({ property: 'Cove', unit: 'C-1', name: 'Net', password: 'pw' });
    expect(readRows('Cove\tC-1\tbox\tNet\tpw').error).toContain('header'); expect(readRows(' ').error).toContain('Nothing'); expect(readRows(HEAD).error).toContain('No units');
  });
  it('spots a number Excel cut short', () => { expect(['1.23457E+11', '#####', '12345678', 'E+11'].map(cutShort)).toEqual([true, true, false, false]); });
});
describe('finding the unit', () => {
  const all = { "D'Majestic Place": ['DM 0710', 'DM 0901', 'DM 1610-1', 'DM 1702', 'DM 1513A', 'DM 1204'], NOVO: ['N-23-10', 'N-11-07A'], 'The Robertson Residency': ['RB S-27-02', 'RS N-23-07'], Swiss: ['SG N-13-08'], 'The Luxe': ['TL B 23-03A', 'TL B 23-03B'],
    'Avara Seputeh': ['AS A1-26-09'], 'Fahrenheit 88': ['FH-H0907'], 'Royce Residence': ['RR L 36-11'], '183 Ampang': ['C-02-03A', 'C-02-03'], Centrestage: ['CS B-07-3A', 'CS B-07-33'], 'Sucasa - Jln Ampang': ['SC 1011'], 'One Residency': ['OR A-03-02'], Other: ['OT A-03-02'] };
  const find = unitFinder(Object.entries(all).flatMap(([property, codes]) => codes.map(unitCode => ({ id: unitCode, unitCode, property }))));
  it.each([["D'Majestic Place Double Room", 'DM 07-10', 'DM 0710'], ["D'Majestic Place Twin Room", 'DM 09-01', 'DM 0901'], ["D' Majestic Place", '16-10-1', 'DM 1610-1'], ["D' Majestic Place", '17-02', 'DM 1702'], ["D' Majestic Place", '15-13A', 'DM 1513A'],
    ['The Robertson Residency 1 BR Deluxe', 'RB N-23-07', 'RS N-23-07'], ['The Robertson Residency 1 BR Deluxe', 'RB S-27-02', 'RB S-27-02'], ['Swiss Garden Superior King', 'SG N-13-08 (3-13-08) *', 'SG N-13-08'], ['Avara Seputeh', 'AS A1 -26-09 (2 br)', 'AS A1-26-09'],
    ['Fahrenheit', 'FH - H0907 (2 BR)', 'FH-H0907'], ['Royce Residence', 'L 36-11', 'RR L 36-11'], ['183 Ampang 5 BR suite', 'C-02-3A', 'C-02-03A'], ['Centrestage Queen Bed', 'CS B-07-3A', 'CS B-07-3A'], ['Sucasa, Jln Ampang', 'SC 10-11 (2 br)', 'SC 1011'], ['One Residency', 'A-03-02 (2 BR)', 'OR A-03-02']
  ])('%s, %s is %s', (property, unit, want) => expect(find({ property, unit })?.unitCode).toBe(want));
  it('leaves a row open rather than guess', () => {
    for (const [property, unit] of [['The Luxe', 'TL B 23-03'], ["D' Majestic Place", '12-03A'], ['NOVO', 'N-11-07'], ['', 'A-03-02'], ['Unknown', 'DM 0710']]) expect(find({ property, unit })).toBe(null);
  });
});
describe('what a row changes', () => {
  const row = (name, password, noWifi = false) => ({ name, password, noWifi });
  it('adds a password, marks a replaced one, and keeps the Wi-Fi text that is there', () => {
    const p = blankPage(); p.unitPriv.u2 = { wpw: 'old', note: 'Keep' }; p.unitInfo.u2 = { en: { wifi: 'Mine', rules: 'Quiet' } };
    expect(planOf(row('UNIT NO.', 'a'), 'u1', p)).toEqual({ password: 'a', text: 'Network name: your unit number', state: 'new' });
    expect(planOf(row('Net', 'b'), 'u2', p)).toEqual({ password: 'b', text: '', state: 'replace' });
    expect(planOf(row('Net', 'old'), 'u2', p).state).toBe('same'); expect(planOf(row('', '', true), 'u1', p)).toMatchObject({ password: '', state: 'text' }); expect(planOf(row('', ''), 'u1', p).state).toBe('none');
    applyPlan(p, 'u1', { password: 'a', text: 'Network name: X' }); applyPlan(p, 'u2', { password: 'b', text: '' });
    expect(p.unitPriv).toEqual({ u1: { wpw: 'a' }, u2: { wpw: 'b', note: 'Keep' } }); expect(p.unitInfo).toEqual({ u1: { en: { wifi: 'Network name: X' } }, u2: { en: { wifi: 'Mine', rules: 'Quiet' } } });
  });
});
