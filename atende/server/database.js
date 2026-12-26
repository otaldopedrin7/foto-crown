import { DatabaseSync } from 'node:sqlite'
import { createTicket, updateTicket, InputError } from '../public/domain.js'
import { seed } from '../public/seed.js'

export function openDatabase(filename, { populate = true } = {}) {
  const db = new DatabaseSync(filename)
  db.exec(`
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 3000;
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS tickets (
      id INTEGER PRIMARY KEY,
      version INTEGER NOT NULL CHECK(version > 0),
      subject TEXT NOT NULL,
      service TEXT NOT NULL,
      description TEXT NOT NULL,
      channel TEXT NOT NULL CHECK(channel IN ('monitor', 'team', 'build')),
      priority TEXT NOT NULL CHECK(priority IN ('low', 'normal', 'high', 'urgent')),
      status TEXT NOT NULL CHECK(status IN ('open', 'working', 'waiting', 'solved')),
      assignee TEXT NOT NULL,
      createdAt INTEGER NOT NULL,
      updatedAt INTEGER NOT NULL CHECK(updatedAt >= createdAt)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS events (
      ticketId INTEGER NOT NULL REFERENCES tickets(id),
      version INTEGER NOT NULL CHECK(version > 0),
      actor TEXT NOT NULL,
      at INTEGER NOT NULL,
      changes TEXT NOT NULL CHECK(json_valid(changes)),
      note TEXT NOT NULL,
      PRIMARY KEY(ticketId, version)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS queue_time ON tickets(updatedAt DESC, id DESC);
  `)

  const queries = {
    all: db.prepare('SELECT * FROM tickets ORDER BY updatedAt DESC, id DESC'),
    one: db.prepare('SELECT * FROM tickets WHERE id = ?'),
    next: db.prepare('SELECT COALESCE(MAX(id), 0) + 1 AS id FROM tickets'),
    events: db.prepare('SELECT * FROM events ORDER BY ticketId, version'),
    history: db.prepare('SELECT * FROM events WHERE ticketId = ? ORDER BY version'),
    insert: db.prepare(`INSERT INTO tickets
      (id,version,subject,service,description,channel,priority,status,assignee,createdAt,updatedAt)
      VALUES (?,?,?,?,?,?,?,?,?,?,?)`),
    log: db.prepare('INSERT INTO events (ticketId,version,actor,at,changes,note) VALUES (?,?,?,?,?,?)'),
    change: db.prepare(`UPDATE tickets SET version=?, priority=?, status=?, assignee=?, updatedAt=?
      WHERE id=? AND version=?`)
  }

  function transaction(work, write = true) {
    db.exec(write ? 'BEGIN IMMEDIATE' : 'BEGIN')
    try {
      const result = work()
      db.exec('COMMIT')
      return result
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }

  function log(id, event) {
    queries.log.run(id, event.version, event.actor, event.at, JSON.stringify(event.changes), event.note)
  }

  function insert(t) {
    queries.insert.run(t.id, t.version, t.subject, t.service, t.description, t.channel,
      t.priority, t.status, t.assignee, t.createdAt, t.updatedAt)
    for (const event of t.events) log(t.id, event)
    return t
  }

  function readEvent({ actor, version, at, changes, note }) {
    return { actor, version, at, changes: JSON.parse(changes), note }
  }

  function find(id) {
    const ticket = queries.one.get(id)
    if (!ticket) throw new InputError('Chamado não encontrado.', 404)
    return { ...ticket, events: queries.history.all(id).map(readEvent) }
  }

  if (populate) transaction(() => {
    if (queries.next.get().id === 1) seed().forEach(insert)
  })

  return {
    close: () => db.close(),
    get: id => transaction(() => find(id), false),
    list: () => transaction(() => {
      // Duas consultas por fila, independentemente do número de chamados.
      const rows = queries.all.all().map(ticket => ({ ...ticket, events: [] }))
      const byId = new Map(rows.map(ticket => [ticket.id, ticket]))
      for (const event of queries.events.all()) byId.get(event.ticketId).events.push(readEvent(event))
      return rows
    }, false),
    create: input => transaction(() => insert(createTicket(input, queries.next.get().id))),
    change: (id, input) => transaction(() => {
      const next = updateTicket(find(id), input)
      const result = queries.change.run(next.version, next.priority, next.status, next.assignee,
        next.updatedAt, id, input.version)
      if (result.changes !== 1) throw new InputError('Versão desatualizada.', 409)
      log(id, next.events.at(-1))
      return next
    })
  }
}
