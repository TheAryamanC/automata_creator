# Regex → Automata Converter

A lightweight, client-side web tool that converts regular expressions into NFA (Non-deterministic Finite Automaton) and a minimal DFA (Deterministic Finite Automaton), and renders clear SVG diagrams (one state per circle).

**Live Demo:** https://thearyamanc.github.io/automata_creator/

**Key features**
- Thompson's construction (regex → NFA)
- Subset construction (NFA → DFA)
- Hopcroft's minimization (minimal DFA)
- Clean SVG visuals: single circle per state, curved bidirectional arrows, non-overlapping self-loops
- Transition tables and example-string generation (BFS) that returns sample accepted strings sorted by length
- No build step — pure HTML/CSS/JavaScript

**Supported regex operators**

| Operator | Meaning | Example |
|---:|:---|:---|
| `a`, `b`, ... | literal alphabet symbols | `abc` |
| `|` | alternation / union | `a|b` |
| `*` | Kleene star (zero or more) | `a*` |
| `+` | one or more | `a+` |
| `?` | optional (zero or one) | `a?` |
| `()` | grouping | `(ab)*` |
| `ε` or `$` | epsilon / empty string | `a|ε` |

## Quick start

Option A — Open locally:

1. Open [index.html](index.html) in a modern browser.

Option B — Run a simple local server (recommended):

```bash
# Using Python 3
python -m http.server 8000

# Open http://localhost:8000 in your browser
```

Then open `http://localhost:8000` in your browser and enter a regular expression in the input box.

## Example regexes

- `(a|b)*abb` — language of strings ending with "abb". Example accepted strings (displayed shortest → longer): `abb`, `aabb`, `babb`, `aaabb`, `ababb`.
- `a(a|b)*` — strings that start with `a`
- `(ab)+` — repeated occurrences of `ab`

## Example-strings feature

The app can generate sample strings accepted by the automaton. It performs a breadth-first search (BFS) over the minimal DFA to find short accepted strings and displays up to 5 examples sorted by length.

This is intended for educational preview and not exhaustive enumeration of the language.

## File overview

```
automata_creator/
├── index.html       # Main UI
├── styles.css       # Styles
├── parser.js        # Regex tokenizer + AST builder
├── automata.js      # Thompson, subset construction, minimization
├── visualizer.js    # SVG rendering helpers
├── app.js           # App wiring, example-string generation, UI handlers
└── README.md        # This file
```

## Implementation notes

- Parsing: regex → AST using a small recursive-descent parser (supports concatenation, alternation, kleene, plus, optional, grouping)
- NFA: Thompson's construction with controlled epsilon transitions
- DFA: subset construction using epsilon-closure
- Minimization: Hopcroft's algorithm for optimal-state DFA
- Visualization: SVG paths using quadratic Bezier curves for curved transitions; layered BFS-based layout prevents overlaps

## Troubleshooting

- If diagrams overlap or look crowded for large regexes, try simplifying the expression or viewing on a larger screen.
- If the browser blocks local file access when opening [index.html](index.html) directly, run a local server (see Quick start).

## Contributing

Contributions, bug reports and PRs are welcome. Please open issues or PRs in the repository and follow a short description of changes.

## License

MIT — see LICENSE for details.