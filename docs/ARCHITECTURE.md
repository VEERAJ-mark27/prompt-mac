# Architecture

- `index.html` owns desktop markup and application surfaces.
- `styles.css` owns the visual design and responsive layout.
- `app.js` owns desktop interactions, window lifecycle, persistence, voice, tool execution, and AI UI.
- `server.js` is an optional Node proxy for the OpenAI Responses API.
- `tests/desktop.test.js` verifies static shell and JARVIS surfaces.

Browser data is stored in `localStorage`. Provider secrets remain server-side. Tool requests are
mapped through a fixed registry; generated text cannot execute arbitrary code or shell commands.
