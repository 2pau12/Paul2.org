/// <reference path="../pb_data/types.d.ts" />
// For the website that shows what is flying over you (lab/sky). It uses the same accounts, but keeps the markers
// in a database of its own, and its helper can't open the account database. So it asks here.

// Who does this login belong to?
routerAdd("GET", "/api/p2/sky/who", (e) => {
  if (e.auth.getBool("banned")) throw new ForbiddenError("");
  return e.json(200, { id: e.auth.id, verified: e.auth.getBool("verified") });
}, $apis.requireAuth("users"));

// Once a day: which of these accounts no longer exist? Their markers are forgotten then.
// Only for this server itself: everything from outside comes through Caddy, which adds X-Forwarded-For.
routerAdd("POST", "/api/p2/sky/gone", (e) => {
  if (e.request.header.get("X-Forwarded-For")) throw new NotFoundError("");
  const ids = [];
  for (const x of (e.requestInfo().body || {}).ids || []) if (/^[a-z0-9]{15}$/.test(String(x)) && ids.length < 500) ids.push(String(x));
  if (!ids.length) return e.json(200, { gone: [] });
  const rows = arrayOf(new DynamicModel({ id: "" }));
  $app.db().select("id").from("users").where($dbx.in("id", ...ids)).all(rows);
  const here = {};
  for (const r of rows) here[r.id] = true;
  return e.json(200, { gone: ids.filter((id) => !here[id]) });
});
