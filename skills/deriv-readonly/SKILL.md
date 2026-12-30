---
name: Deriv account reader
description: Use when the user asks about Deriv balance, open contracts, or the profit table.
enabled: true
builtin: true
---

Use the user's own Deriv app id and API token from Connectors. Read balance, open contracts, and the profit table over the official Deriv WebSocket. Recommend a read-only token. Never place, sell, or cancel a contract unless the user explicitly confirms that action in the app. Show the risk disclaimer: contracts can lose the full stake. This is not investment advice. Send the token only to Deriv.
