// em as its slices, one per directory under src/slices, each named in its slice's note. A modeler's
// call is a command, recorded as the event of src/slices/events.ts it replays into. An error refuses
// the model, so it is a reject of the slice that finds it; a warning refuses nothing, so it is a row
// of the view that lists it.
//
// Each specification is a model too: its given and when are calls, one per line of an index.ts after
// the import and `export default m.model()`. test/em-model.test.ts runs em on each. Specifications
// with the same calls are one run, each slice saying its part, and together they say everything em
// prints for it.
import { d, m, t } from "#em"

export default m.model("em", {
  description: "Checks an event model written in TypeScript, as the modeler writes it.",
})

m.actor("Modeler")
m.screen("Editor").note("index.ts and its modules; the compiler checks each call as it is typed.")
m.screen("Canvas")
m.screen("Terminal")
m.stream("Source")

m.chapter("Write", 1)
m.chapter("Check", 2)

const call = t.string().describe('the call as written, such as m.event("Created", {})')

m.command("Declare", { call })
m.event("Declared", {
  name: t.string(),
  data: call,
  at: t.string().describe("where, as index.ts:3"),
  again: t.array(t.string()).describe("where the name is declared again"),
  stream: t.string().optional().describe("the stream an event's .stream() names"),
  system: t.string().optional().describe("the system an event's .external() names"),
  missed: t.array(t.string()).optional().describe("why a lane it names isn't one"),
}).stream(d.Source)

m.command("WriteSlice", { call })
m.event("SliceWritten", { slice: call, line: t.string() }).stream(d.Source)

m.command("Load", {})
m.event("Loaded", {}).stream(d.Source)

const row = { message: t.string().key() }
m.view("ModelProblems", row)
m.view("Messages", row)

/** The events `calls` record, the first on line 3. */
const recorded = (...calls: string[]) =>
  calls.map((c, i) => {
    const at = `index.ts:${i + 3}`
    return c.startsWith("m.slice(")
      ? d.SliceWritten({ slice: c, line: at })
      : d.Declared({ name: /"(\w+)"/.exec(c)?.[1] ?? "", data: c, at, again: [] })
  })
const declare = (c: string) => d.Declare({ call: c })
const write = (c: string) => d.WriteSlice({ call: c })
const load = d.Load({})

// A slice that records Created and assumes it happened before, so nothing else needs to read it.
const create = ['m.command("Create", { id: t.string() })', 'm.event("Created", { id: t.string() })']
const records = "m.slice().command(d.Create).event(d.Created)"
const spec =
  '.spec("s", { given: d.Created({ id: "0" }), when: d.Create({ id: "1" }), then: d.Created({ id: "1" }) })'
const started = [
  'm.command("Start", {})',
  'm.event("Started", {})',
  'm.slice().command(d.Start).event(d.Started).spec("s", { given: d.Started({}), when: d.Start({}), then: d.Started({}) })',
]
const automation = (command: string) =>
  `m.slice().automation(d.Started).command(d.Create${command}).event(d.Created).spec("a", { given: [d.Started({}), d.Created({ id: "0" })], then: d.Created({ id: "1" }) })`
const seen = ['m.actor("A")', 'm.view("Table", { id: t.string().key() })']
const shows =
  'm.slice().view(d.Table).event(d.Created).actor(d.A).spec("v", { given: d.Created({ id: "1" }), then: d.Table({ id: "1" }) })'
const lanes = ['m.stream("Lists")', 'm.external("Mail")', ...create.slice(0, 1), records + spec]
const chapters = [...create, 'm.chapter("A")', 'm.chapter("B")']
const keys = [
  ...create,
  records + spec,
  'm.command("Move", {})',
  'm.event("Moved", {})',
  'm.slice().command(d.Move).event(d.Moved).spec("s", { given: d.Moved({}), when: d.Move({}), then: d.Moved({}) })',
  'm.actor("A")',
  'm.view("Table", { id: t.string().key(), n: t.string().key() })',
]
const keysWrong =
  'm.slice().view(d.Table).event(d.Created).event(d.Moved).actor(d.A).spec("v", { given: [d.Created({ id: "1" }), d.Moved({})], then: d.Table({ id: "1", n: "1" }) })'
const misplaced = (clauses: string) => `${records}.spec("Wrong", { ${clauses} })`
const unspecified = [...create, records]

m.slice()
  .command(d.Declare)
  .event(d.Declared, (c) => ({
    name: m.generate(c.Declare.call),
    data: c.Declare.call,
    at: m.generate(),
    again: m.generate(),
    stream: m.generate(c.Declare.call),
    system: m.generate(c.Declare.call),
    missed: m.generate(c.Declare.call),
  }))
  .chapter(d.Write)
  .actor(d.Modeler)
  .screen(d.Editor)
  .note(
    "src/slices/declare. A second declaration of a name is folded into the first's Declared, as again, and rejected.",
  )
  .spec("An event is declared", {
    given: recorded('m.stream("Lists")', ...create.slice(0, 1), records + spec),
    when: declare('m.event("Created", { id: t.string() }).stream(d.Lists)'),
    then: d.Declared({
      name: "Created",
      data: 'm.event("Created", { id: t.string() }).stream(d.Lists)',
      at: "index.ts:6",
      again: [],
      stream: "Lists",
    }),
  })
  .spec("A name declared twice", {
    given: recorded('m.screen("Form")'),
    when: declare('m.screen("Form")'),
    reject: "Form: declared twice, at index.ts:3 and index.ts:4. Keep one.",
  })
  .spec("A stream that isn't declared", {
    given: recorded(...create.slice(0, 1), records + spec),
    when: declare('m.event("Created", { id: t.string() }).stream(d.Lists)'),
    reject: 'Lists: not declared. Declare it with m.stream("Lists").',
  })
  .spec("A lane that isn't a declaration", {
    given: recorded(...create.slice(0, 1), records + spec),
    when: declare('m.event("Created", { id: t.string() }).stream("Lists")'),
    reject: "Created: Lists is not a declaration. Pass d.Name.",
  })
  .spec("An event in a stream and a system", {
    given: recorded(...lanes),
    when: declare('m.event("Created", { id: t.string() }).stream(d.Lists).external(d.Mail)'),
    reject:
      "Created: in stream Lists and system Mail. Keep one: .stream() for ours, .external() for theirs.",
  })

m.slice()
  .command(d.WriteSlice)
  .event(d.SliceWritten, (c) => ({ slice: c.WriteSlice.call, line: m.generate() }))
  .chapter(d.Write)
  .actor(d.Modeler)
  .screen(d.Editor)
  .note(
    "src/slices/write-slice: one slice as written, its specifications among its steps. The compiler refuses most of these as they are typed; em json and em proto run no compiler.",
  )
  .spec("A slice records an event", {
    given: recorded(...create),
    when: write(records + spec),
    then: d.SliceWritten({ slice: records + spec, line: "index.ts:5" }),
  })
  .spec("A view two slices build", {
    given: recorded(...create, records + spec, ...seen, shows),
    when: write("m.slice().view(d.Table).event(d.Created)"),
    reject:
      "Table: built by two slices. Move the second's events and specifications into the first.",
  })
  .spec("A slice in two chapters", {
    given: recorded(...chapters),
    when: write(`${records}.chapter(d.A).chapter(d.B)${spec}`),
    reject: "Create: joins A and B. Keep one .chapter().",
  })
  .spec("A step that doesn't exist", {
    given: recorded(...create),
    when: write(`${records}.comand(d.Create)${spec}`),
    reject: "Create  There is no step .comand().",
  })
  .spec("A command with no event", {
    given: recorded(...create.slice(0, 1)),
    when: write("m.slice().command(d.Create)"),
    reject: "Create: no event. Add .event() after .command(d.Create).",
  })
  .spec("A view with no event", {
    given: recorded('m.actor("A")', 'm.view("Table", {})'),
    when: write('m.slice().view(d.Table).actor(d.A).spec("v", { then: d.Table({}) })'),
    reject: "Table: no event. Add .event() after .view(d.Table).",
  })
  .spec("A state view's method with no name", {
    given: recorded(...create, records + spec, seen[1] ?? "", 'm.service("Api")'),
    when: write(
      'm.slice().view(d.Table).event(d.Created).service(d.Api).spec("v", { given: d.Created({ id: "1" }), then: d.Table({ id: "1" }) })',
    ),
    reject: 'Table: method has no name. Write .service(d.Api, "ListTable").',
  })
  .spec("A mapping that threw", {
    given: recorded(...create),
    when: write(
      `m.slice().command(d.Create).event(d.Created, () => { throw new Error("boom") })${spec}`,
    ),
    reject: "Create  Created: mapping failed. It threw: boom",
  })
  .spec("A value generated from what isn't a field", {
    given: recorded(...create),
    when: write(
      `m.slice().command(d.Create).event(d.Created, () => ({ id: m.generate(1) }))${spec}`,
    ),
    reject:
      "Create  Created: generated from something that isn't a field. m.generate() takes fields of c, such as m.generate(c.AddNote.title), not 1.",
  })
  .spec("An automation's command field with no source", {
    given: recorded(...started, ...create),
    when: write(automation("")),
    reject:
      "Create  Create: id has no source. Add id to a step before .command(), or set it in the mapping.",
  })
  .spec("An event field with no source", {
    given: recorded('m.command("Create", {})', create[1] ?? ""),
    when: write(
      `${records}.spec("s", { given: d.Created({ id: "0" }), when: d.Create({}), then: d.Created({ id: "1" }) })`,
    ),
    reject:
      "Create  Created: id has no source. Add id to a step before .event(), or set it in the mapping.",
  })
  .spec("A view field with no source", {
    given: recorded(...keys),
    when: write(keysWrong),
    reject:
      "Table  Table: n has no source. Add .event() with an event that carries n, or set it in a mapping.",
  })
  .spec("An event without its view's key", {
    given: recorded(...keys),
    when: write(keysWrong),
    reject: "Table  Created: doesn't say which Table row. Give it n, or set it in its mapping.",
  })
  .spec("An event without two of its view's keys", {
    given: recorded(...keys),
    when: write(keysWrong),
    reject:
      "Table  Moved: doesn't say which Table row. Give it id and n, or set them in its mapping.",
  })
  .spec("A command field no event keeps", {
    given: recorded(...create.slice(0, 1), 'm.event("Created", {})'),
    when: write(
      `${records}.spec("s", { given: d.Created({}), when: d.Create({ id: "1" }), then: d.Created({}) })`,
    ),
    reject:
      "index.ts:5  Create: id is never recorded. Record it in Created, send it in an external event of a system that keeps it, such as a keystore, or remove it.",
  })
  .spec("A command field a call's external event doesn't send", {
    given: recorded(
      ...create.slice(0, 1),
      'm.external("Mail")',
      'm.event("Sent", {}).external(d.Mail)',
    ),
    when: write(
      'm.slice().command(d.Create).event(d.Sent).spec("s", { when: d.Create({ id: "1" }), then: d.Sent({}) })',
    ),
    reject:
      "index.ts:6  Create: id is never recorded. An external event is what its call sends and gets back: add it to Sent. Or remove it.",
  })
  .spec("A command field neither its event nor its call's external event keeps", {
    given: recorded(
      ...create.slice(0, 1),
      'm.event("Created", {})',
      'm.external("Mail")',
      'm.event("Sent", {}).external(d.Mail)',
    ),
    when: write(
      `${records}.event(d.Sent).spec("s", { given: d.Created({}), when: d.Create({ id: "1" }), then: [d.Created({}), d.Sent({})] })`,
    ),
    reject:
      "index.ts:7  Create: id is never recorded. An external event is what its call sends and gets back: add it to Sent. Or record it in Created, or remove it.",
  })
  .spec("A view built from an external event", {
    given: recorded(
      'm.external("Mail")',
      'm.event("Received", { id: t.string() }).external(d.Mail)',
      'm.actor("A")',
      'm.view("Inbox", { id: t.string().key() })',
    ),
    when: write(
      'm.slice().view(d.Inbox).event(d.Received).actor(d.A).spec("v", { given: d.Received({ id: "1" }), then: d.Inbox({ id: "1" }) })',
    ),
    reject:
      "Inbox  Received: not stored, so it can't build Inbox. Translate it into an event of ours, then project that.",
  })
  .spec("A specification that threw", {
    given: recorded(...create),
    when: write(`${records}${spec}.spec("Boom", () => { throw new Error("boom") })`),
    reject: 'Create  "Boom": didn\'t run. It threw: boom',
  })
  .spec("A value that doesn't fit its field", {
    given: recorded(...create),
    when: write(
      `${records}.spec("s", { given: d.Created({ id: "0" }), when: d.Create({ id: 1 }), then: d.Created({ id: "1" }) })`,
    ),
    reject:
      'Create  Create: id isn\'t valid in "s". Invalid input: expected string, received number',
  })
  .spec("A value that isn't an object", {
    given: recorded(...create),
    when: write(
      `${records}.spec("s", { given: d.Created({ id: "0" }), when: d.Create(null), then: d.Created({ id: "1" }) })`,
    ),
    reject: 'Create  Create: isn\'t valid in "s". Invalid input: expected object, received null',
  })
  .spec("A field computed in the mapping", {
    given: recorded(
      ...create.slice(0, 1),
      'm.event("Created", { id: t.string(), title: t.string() })',
    ),
    when: write(
      'm.slice().command(d.Create).event(d.Created, (c) => ({ title: c.Create.id + "!" })).spec("s", { given: d.Created({ id: "0", title: "0!" }), when: d.Create({ id: "1" }), then: d.Created({ id: "1", title: "1!" }) })',
    ),
    reject:
      "Create  Created: title is computed in the mapping. Set it to a source field, a t.literal(), or m.generate() with what it is made from.",
  })
  .spec("An automation that generates its command's field", {
    given: recorded(...started, ...create),
    when: write(automation(", () => ({ id: m.generate() })")),
    reject:
      "Create  Create: id has no source: an automation can't generate it. Add id to Started or a view it queries, or generate it in an event Create records.",
  })
  .spec("Two slices on one method", {
    given: recorded(...create, 'm.service("Api")', `${records}.service(d.Api)${spec}`),
    when: write(`${records}.service(d.Api)${spec}`),
    reject:
      'Create  Api: Create is used twice, also by Create. Name this one with .service(d.Api, "Name").',
  })
  .spec("A command in a given", {
    given: recorded(...create),
    when: write(
      misplaced(
        'given: d.Create({ id: "1" }), when: d.Create({ id: "1" }), then: d.Created({ id: "1" })',
      ),
    ),
    reject:
      "Create (Create): in given, but is a command. given lists events that already happened.",
  })
  .spec("An actor in a given", {
    given: recorded(...create, 'm.actor("A")'),
    when: write(
      misplaced('given: d.A({}), when: d.Create({ id: "1" }), then: d.Created({ id: "1" })'),
    ),
    reject: "A (Create): in given, but is an actor. given lists events that already happened.",
  })
  .spec("A system's lane in a given", {
    given: recorded(...create, 'm.external("Mail")'),
    when: write(
      misplaced('given: d.Mail({}), when: d.Create({ id: "1" }), then: d.Created({ id: "1" })'),
    ),
    reject:
      "Mail (Create): in given, but is an External System. given lists events that already happened.",
  })
  .spec("An event in a when", {
    given: recorded(...create),
    when: write(misplaced('when: d.Created({ id: "1" }), then: d.Created({ id: "1" })')),
    reject: "Created (Create): in when, but is an event. when is this slice's command.",
  })
  .spec("A screen in a when", {
    given: recorded(...create, 'm.screen("Form")'),
    when: write(misplaced('when: d.Form({}), then: d.Created({ id: "1" })')),
    reject: "Form (Create): in when, but is a screen. when is this slice's command.",
  })
  .spec("A row of another view in a then", {
    given: recorded(...create, records + spec, ...seen, 'm.view("Other", { id: t.string() })'),
    when: write(
      'm.slice().view(d.Table).event(d.Created).actor(d.A).spec("Wrong", { given: d.Created({ id: "1" }), then: d.Other({ id: "1" }) })',
    ),
    reject: "Other (Table): in then, but is not what this view shows. then lists rows of Table.",
  })
  .spec("A view in a command's then", {
    given: recorded(...create, 'm.view("Table", { id: t.string() })'),
    when: write(misplaced('when: d.Create({ id: "1" }), then: d.Table({ id: "1" })')),
    reject:
      "Table (Create): in then, but is a view. then lists the events that result; reject says why the command is refused.",
  })
  .spec("A service in a command's then", {
    given: recorded(...create, 'm.service("Api")'),
    when: write(misplaced('when: d.Create({ id: "1" }), then: d.Api({})')),
    reject:
      "Api (Create): in then, but is a service. then lists the events that result; reject says why the command is refused.",
  })

m.slice()
  .command(d.Load)
  .event(d.Loaded)
  .chapter(d.Check)
  .actor(d.Modeler)
  .screen(d.Canvas)
  .note(
    "src/slices/load runs the modules and replays their calls as the events Write records; src/slices/model finds in them what only every slice together shows, and rejects what is wrong.",
  )
  .spec("A model that loads", {
    given: recorded('m.actor("A")'),
    when: load,
    then: d.Loaded({}),
  })
  .spec("A model not exported", {
    given: recorded('m.model("Case")'),
    when: load,
    reject: 'No model: add `export default m.model("Name")` to one file.',
  })
  .spec("An optional field no slice fills", {
    given: recorded(
      'm.command("Create", {})',
      'm.event("Created", { tag: t.string().optional() })',
      `${records}.spec("s", { given: d.Created({}), when: d.Create({}), then: d.Created({}) })`,
    ),
    when: load,
    reject:
      "Created: tag has no source. No slice fills it: add tag to a command that records Created, or set it in a mapping.",
  })
  .spec("An optional command field nothing issues", {
    given: recorded(
      'm.command("Create", { tag: t.string().optional() })',
      'm.event("Created", { tag: t.string().optional() })',
      ...started,
      'm.slice().automation(d.Started).command(d.Create).event(d.Created).spec("a", { given: [d.Started({}), d.Created({})], then: d.Created({}) })',
    ),
    when: load,
    reject:
      "Create: tag has no source. No slice fills it: add tag to what issues Create, or set it in a mapping.",
  })
  .spec("A query of a view nothing builds", {
    given: recorded(
      ...create,
      seen[1] ?? "",
      'm.slice().automation(d.Table).command(d.Create).event(d.Created).spec("a", { given: d.Created({ id: "0" }), then: d.Created({ id: "1" }) })',
    ),
    when: load,
    reject:
      "Create  Table: nothing builds it. Add a state view: m.slice().view(d.Table).event(d.Event).",
  })
  .spec("An event a view is built from that nothing records", {
    given: recorded(create[1] ?? "", ...seen, shows),
    when: load,
    reject:
      "Table  Created: nothing records it. Add .event(d.Created) to the slice that causes it.",
  })

m.slice()
  .view(d.ModelProblems)
  .event(d.Declared, (c) => ({ message: m.generate(c.Declared.at) }))
  .event(d.SliceWritten, (c) => ({ message: m.generate(c.SliceWritten.line) }))
  .chapter(d.Check)
  .actor(d.Modeler)
  .screen(d.Canvas)
  .note("src/slices/model: what the model has yet to say, which only every slice together shows.")
  .spec("An event nothing reads", {
    given: recorded(...unspecified),
    then: d.ModelProblems({
      message:
        "Create  Created: unused. Add .automation(d.Created), or .event(d.Created) to a state view.",
    }),
  })
  .spec("A view no one reads", {
    given: recorded(
      ...create,
      records + spec,
      seen[1] ?? "",
      'm.slice().view(d.Table).event(d.Created).spec("v", { given: d.Created({ id: "1" }), then: d.Table({ id: "1" }) })',
    ),
    then: d.ModelProblems({
      message: "Table: unused. Add .actor(), .query(d.Table, …) or .automation(d.Table).",
    }),
  })
  .spec("An external event a specification assumes that nothing translates", {
    given: recorded(
      ...create,
      'm.external("Mail")',
      'm.event("Received", {}).external(d.Mail)',
      `${records}.spec("s", { given: [d.Created({ id: "0" }), d.Received({})], when: d.Create({ id: "1" }), then: d.Created({ id: "1" }) })`,
    ),
    then: d.ModelProblems({
      message: "Create  Received: nothing translates it. Add .translation(d.Received).",
    }),
  })
  .spec("A chapter no slice joins", {
    given: recorded(...chapters, `${records}.chapter(d.A).chapter(d.B)${spec}`),
    then: d.ModelProblems({ message: "B: no slices. Add .chapter(d.B) to one." }),
  })
  .spec("A stream with no events", {
    given: recorded(
      ...lanes,
      'm.event("Created", { id: t.string() }).stream(d.Lists).external(d.Mail)',
    ),
    then: d.ModelProblems({ message: "Lists: no events. Add .stream(d.Lists) to one." }),
  })
  .spec("An event in no stream", {
    given: recorded(
      'm.stream("Lists")',
      ...create.slice(0, 1),
      'm.event("Created", { id: t.string() }).stream(d.Lists)',
      records + spec,
      'm.command("Move", {})',
      'm.event("Moved", {})',
      'm.slice().command(d.Move).event(d.Moved).spec("s", { given: d.Moved({}), when: d.Move({}), then: d.Moved({}) })',
    ),
    then: d.ModelProblems({
      message:
        "Moved: no stream. Add .stream() where it's declared, with the stream it belongs to.",
    }),
  })
  .spec("Declarations no slice uses", {
    given: recorded(
      'm.command("Archive", {})',
      'm.view("Table", {})',
      'm.event("Moved", {})',
      'm.external("Mail")',
      'm.event("Received", {}).external(d.Mail)',
    ),
    then: [
      d.ModelProblems({
        message:
          "Archive: nothing sends it. Add m.slice().command(d.Archive) with the event it records.",
      }),
      d.ModelProblems({
        message: "Table: nothing builds it. Add m.slice().view(d.Table).event(d.Event).",
      }),
      d.ModelProblems({
        message: "Moved: nothing records it. Add .event(d.Moved) to the slice that causes it.",
      }),
      d.ModelProblems({
        message: "Received: nothing translates it. Add m.slice().translation(d.Received).",
      }),
    ],
  })

m.slice()
  .view(d.Messages)
  .event(d.SliceWritten, (c) => ({ message: m.generate(c.SliceWritten.line) }))
  .chapter(d.Check)
  .actor(d.Modeler)
  .screen(d.Terminal)
  .note(
    "src/slices/write-slice: what one slice has yet to say. It refuses nothing, so it is a row here.",
  )
  .spec("A command with no specification", {
    given: recorded(...unspecified),
    then: d.Messages({
      message: "Create  Created: missing specification. Add a .spec whose then has Created(…).",
    }),
  })
  .spec("A state view with no specification", {
    given: recorded(
      ...create,
      records + spec,
      ...seen,
      "m.slice().view(d.Table).event(d.Created).actor(d.A)",
    ),
    then: d.Messages({
      message: "Table: missing specification. Add a .spec whose then has Table(…).",
    }),
  })
  .spec("An empty slice", {
    given: recorded("m.slice()"),
    then: d.Messages({
      message:
        "slice 1: empty. Start it with .command(), .view(), .automation() or .translation().",
    }),
  })
  .spec("An automation with no command", {
    given: recorded(
      ...started,
      'm.slice().automation(d.Started).spec("a", { given: d.Started({}), then: [] })',
    ),
    then: d.Messages({
      message: "Started: no command. Add .command() after .automation(d.Started).",
    }),
  })
  .spec("A translation with no command", {
    given: recorded(
      'm.external("Mail")',
      'm.event("Received", {}).external(d.Mail)',
      'm.slice().translation(d.Received).spec("t", { given: d.Received({}), then: [] })',
    ),
    then: d.Messages({
      message: "Received: no command. Add .command() after .translation(d.Received).",
    }),
  })
  .spec("A command that records nothing yet, with no specification", {
    given: recorded(...create.slice(0, 1), "m.slice().command(d.Create)"),
    then: d.Messages({
      message: "Create: missing specification. Add a .spec whose when is Create(…).",
    }),
  })
  .spec("A trigger no specification gives", {
    given: recorded(
      ...started,
      ...create,
      `m.slice("React").automation(d.Started).command(d.Create, () => ({ id: t.literal("1") })).event(d.Created)${spec}`,
    ),
    then: d.Messages({
      message: "React  Started: missing specification. Add a .spec whose given has Started(…).",
    }),
  })
  .spec("A screen no one sees", {
    given: recorded(...create, 'm.screen("Form")', `${records}.screen(d.Form)${spec}`),
    then: d.Messages({ message: "Create  Form: no one sees it. Add .actor() for who does." }),
  })
