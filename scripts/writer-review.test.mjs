import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { randomUUID } from 'node:crypto'
const { PGlite } = createRequire(import.meta.url)('@electric-sql/pglite')
const db = new PGlite()
const [a, b, c, h, k] = Array.from({ length: 5 }, () => randomUUID())
await db.exec(`create role anon; create role authenticated; create schema auth;
create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql as $$select current_setting('test.uid')::uuid$$;
grant usage on schema auth to authenticated;
create table hospitals(id uuid primary key,status text,type text);
create table hospital_members(hospital_id uuid,user_id uuid,email text,status text,role text);
insert into auth.users values ('${a}'),('${b}'),('${c}');
insert into hospitals values ('${h}','active','psychiatric'),('${k}','active','long_term_care');
insert into hospital_members values ('${h}','${a}','a','active','admin'),('${h}','${b}','b','active','manager'),('${k}','${c}','c','active','admin');`)
await db.exec(readFileSync('supabase/migrations/20261228000000_writer_reviews.sql', 'utf8'))
const login = (id) => db.exec("set role authenticated; set test.uid='" + id + "'")
const submit = (id) =>
  db.query(
    "insert into writer_reviews (hospital_id,reviewer_id,title,body,due_date) values ($1,$2,'검토','기록',current_date) returning id",
    [h, id],
  )
const decide = () => db.query("update writer_reviews set decision='approved' returning decided_at")
await login(a)
await assert.rejects(submit(c))
await assert.rejects(submit(a))
await submit(b)
assert.equal((await decide()).rows.length, 0)
await login(c)
assert.equal((await db.query('select * from writer_reviews')).rows.length, 0)
assert.equal((await db.query('select * from writer_members($1)', [h])).rows.length, 0)
await login(b)
await assert.rejects(db.query("update writer_reviews set body='변경'"))
assert.ok((await decide()).rows[0].decided_at)
assert.equal((await decide()).rows.length, 0)
await db.exec("reset role;update hospital_members set status='removed' where email='b'")
await login(b)
assert.equal((await db.query('select * from writer_reviews')).rows.length, 0)
await db.close()
console.log('PASS: assigned decision, immutability, tenant isolation, membership revocation')
