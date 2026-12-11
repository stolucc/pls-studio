// A text field for a value that is typed as text and parsed (a list of numbers, of names, a matrix): the text stays as
// typed while it is edited, so separators, decimal points and spaces can be typed before what follows them. A field
// that showed the parsed value printed again would drop them at each keystroke ("1," prints as "1", "0." as "0").

import { useState } from 'react';

/** Whether two parsed values are the same (as JSON, so that lists and matrices compare by content). */
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function ParsedTextInput<T>({
  value,
  parse,
  print,
  onChange,
  multiline = false,
  ...field
}: {
  value: T;
  /** The value of a text (never throws). */
  parse: (text: string) => T;
  /** The text of a value: shown at first, and when the value changes other than by typing here. */
  print: (value: T) => string;
  onChange: (value: T) => void;
  /** A textarea (one line per row) rather than one line. */
  multiline?: boolean;
  id?: string;
  className?: string;
  placeholder?: string;
  rows?: number;
  maxLength?: number;
  'aria-label'?: string;
}) {
  const [text, setText] = useState(() => print(value));
  // The text as typed while it still means the value; else (a reset, a project opened) the value printed.
  const shown = same(parse(text), value) ? text : print(value);
  const edit = (t: string) => {
    setText(t);
    onChange(parse(t));
  };
  return multiline ? (
    <textarea {...field} value={shown} onChange={(e) => edit(e.target.value)} />
  ) : (
    <input {...field} value={shown} onChange={(e) => edit(e.target.value)} />
  );
}
