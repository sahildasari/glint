# Glint

A fast keyboard launcher for GNOME Shell 46. Press `Ctrl+Space` and type.

https://github.com/user-attachments/assets/295541ed-556b-47a5-b2dd-506c550ce2ca

## Features

### Search

- **Most used apps:** your top 6 are listed before you type.
- **Apps:** names that start with your text come first, then the apps you use most.
- **Files, settings and more:** results from the search providers enabled under Search in GNOME Settings.
- **System actions:** `lock`, `suspend`, `power off` and so on.

### Calculator

Type a calculation such as `12*8` and press `Enter` to copy the answer.

- Operators: `+ - * /`, brackets, powers (`2^10`), percentages (`20% * 50`) and remainders (`20 % 3`)
- Functions: `sqrt`, `abs`, `round`, `floor`, `ceil`, `ln`, `log`, `sin`, `cos`, `tan` (angles in radians)
- Constants: `pi`, `e`

### Web search

| Type | Searches |
|---|---|
| `g cats` | Google |
| `yt music` | YouTube |
| `w penguins` | Wikipedia |
| `gh linux` | GitHub |
| `m paris` | OpenStreetMap |
| `d news` | DuckDuckGo |

Without a prefix, the last result searches DuckDuckGo for your text.

### Keys

| Key | Action |
|---|---|
| `Ctrl+Space` | Open or close Glint |
| `↑` `↓` or `Tab` | Move through the results |
| `Enter` | Open the selected result |
| `Ctrl+Enter` | Open a new window, if the app supports it |
| `Esc` | Close |

### Preferences

Shortcut, opening with the Super key instead of the overview, theme (system, dark or light), width, distance from the top, and the color of the text cursor and selected text.

## Privacy

Web searches open in your browser, and only when you choose one. Glint sends nothing itself. It writes to the clipboard when you press Enter on an answer, or on a result that offers text to copy, and never reads it.

## Credits

Glint is a fork of [Spotlight](https://github.com/itsnin/spotlight) by itsnin.

## License

GPL-3.0-or-later. See [LICENSE](LICENSE).
