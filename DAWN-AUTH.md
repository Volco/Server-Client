# Classic Dawn login

Deploy and restart the **Dawn battle server first**, then rebuild the classic client. The server needs Node 22.18+ with `node:sqlite` and write access to `databases/`. It creates `databases/dawn-sessions.db` on first use. Keep this file private and outside the web root.

The browser sends the password directly to Showdown whether or not **Stay signed in (14 days)** is checked. With the box checked, the browser creates a non-exportable signing key in IndexedDB. Dawn records the public key, account ID, verified account type and expiration only after it accepts the Showdown assertion. Guests, bots, system operators and accounts with a Showdown lock or ban cannot enroll.

On refresh, the browser signs a fresh challenge for that account and connection. Dawn checks the signature and runs its normal login and punishment checks. Restoring never extends the 14 days. Logging out clears the browser key and revokes that device on Dawn. Changing a Showdown password or logging out on another site does not revoke an independent Dawn login.

After both builds are live, verify a checked login survives refresh and logout returns to a guest on the next refresh. An unchecked login should last only for the connection. The client no longer calls `/dawn-auth`. Retire the old reverse proxy route and `dawn-auth.service` after rollout. Existing proxy sessions do not transfer; users sign in again once.
