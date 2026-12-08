import { describe, expect, it } from 'vitest';
import { backspace, createInitials, down, initialsText, left, right, type, up } from './initials';

describe('initials', () => {
  it('starts from the saved initials, or AAA', () => {
    expect(initialsText(createInitials())).toBe('AAA');
    expect(initialsText(createInitials(null))).toBe('AAA');
    expect(initialsText(createInitials('ZOE'))).toBe('ZOE');
    expect(initialsText(createInitials('MJ'))).toBe('MJ ');
    expect(initialsText(createInitials('   '))).toBe('AAA');
    expect(initialsText(createInitials('a1!'))).toBe('AAA');
    expect(createInitials('ZOE').cursor).toBe(0);
  });
  it('types a letter and moves on, staying on the last place', () => {
    const s = createInitials();
    expect(type(s, 'q')).toBe(true);
    expect(type(s, 'B')).toBe(true);
    expect(s.cursor).toBe(2);
    type(s, 'x');
    type(s, 'Y');
    expect(initialsText(s)).toBe('QBY');
    expect(s.cursor).toBe(2);
    expect(type(s, '7')).toBe(false);
    expect(type(s, 'AB')).toBe(false);
    expect(type(s, ' ')).toBe(true);
    expect(initialsText(s)).toBe('QB ');
  });
  it('up and down wrap around through the space', () => {
    const s = createInitials();
    down(s);
    expect(s.letters[0]).toBe(' ');
    down(s);
    expect(s.letters[0]).toBe('Z');
    up(s);
    up(s);
    expect(s.letters[0]).toBe('A');
    s.letters[0] = 'Z';
    up(s);
    expect(s.letters[0]).toBe(' ');
  });
  it('moves the cursor within the three places', () => {
    const s = createInitials();
    left(s);
    expect(s.cursor).toBe(0);
    right(s);
    right(s);
    right(s);
    expect(s.cursor).toBe(2);
    left(s);
    expect(s.cursor).toBe(1);
  });
  it('backspace blanks the letter, then steps left', () => {
    const s = createInitials('ABC');
    s.cursor = 2;
    backspace(s);
    expect(initialsText(s)).toBe('AB ');
    expect(s.cursor).toBe(2);
    backspace(s);
    expect(initialsText(s)).toBe('A  ');
    expect(s.cursor).toBe(1);
    backspace(s);
    backspace(s);
    backspace(s);
    expect(initialsText(s)).toBe('   ');
    expect(s.cursor).toBe(0);
  });
});
