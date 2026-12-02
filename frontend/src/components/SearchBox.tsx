import { useEffect, useRef, useState } from "react";

import { Search } from "./icons";

/** Searches as you type, after a short pause. */
export function SearchBox({
  value,
  onSearch,
  placeholder = "Search",
  delay = 300,
}: {
  value: string;
  onSearch: (q: string) => void;
  placeholder?: string;
  delay?: number;
}) {
  const [text, setText] = useState(value);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef(onSearch);
  latest.current = onSearch;

  // Follow outside changes, such as "Clear search".
  useEffect(() => setText(value), [value]);
  useEffect(() => () => (timer.current ? clearTimeout(timer.current) : undefined), []);

  return (
    <div className="search">
      <Search size={16} aria-hidden="true" />
      <input
        type="search"
        aria-label={placeholder}
        placeholder={placeholder}
        value={text}
        maxLength={200}
        onChange={(e) => {
          const next = e.target.value;
          setText(next);
          if (timer.current) clearTimeout(timer.current);
          timer.current = setTimeout(() => latest.current(next.trim()), delay);
        }}
      />
    </div>
  );
}
