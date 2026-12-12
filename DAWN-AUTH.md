# Classic Dawn login

Start the proxy **before rebuilding the client**. It needs Node 22.18+ and no npm packages. Run as the unprivileged service account, from the client checkout:

```sh
sudo install -d -m 700 -o "$(id -un)" /var/lib/dawn-auth
node dawn-auth.cjs
```

Keep the process running with your service manager. On the HTTPS host `play.dawn-ps.com`, proxy only the exact path below. For nginx, put the zone in `http` and the location in the HTTPS `server` block:

```nginx
limit_req_zone $binary_remote_addr zone=dawn_auth:10m rate=30r/m;

location = /dawn-auth {
    limit_req zone=dawn_auth burst=10 nodelay;
    client_max_body_size 8k;
    proxy_cache off;
    proxy_pass http://127.0.0.1:8787;
}
```

Keep request bodies and cookies out of logs. The proxy forwards credentials to Showdown over HTTPS and stores only the upstream session cookie, a hashed Dawn token and its expiry. Protect the database as a credential store. Refresh requests a fresh assertion. Logout revokes the Dawn token immediately. Showdown may end a session before the 14-day maximum.
