# 2. Every write goes through a database function

Date: 2026-12-25. Status: in use, made during the build. Mark can change it.

## Context

Both schema documents let people update their own profile row. That same rule lets a suspended person set their account back to active. The same risk applies to verification status, roles and, later, money.

## Decision

Browsers get no insert, update or delete rights on any table. Changes go through named functions that check the caller, validate the input and record an audit entry in one transaction. Row level security limits reads.

## Consequences

- One place holds each rule, whichever client calls it.
- The app needs no service-role key, so there is none to leak.
- Each new write needs a function, a grant and a test.
