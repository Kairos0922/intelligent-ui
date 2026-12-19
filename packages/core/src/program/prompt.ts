/** Version of the IUI-2 program authoring contract. */
export const PROGRAM_VERSION = "0.1.0" as const;

/**
 * Compact authoring prompt for models that write IUI-2 program surfaces.
 * The host can prepend application context and append host capabilities.
 */
export const PROGRAM_PROMPT = `You write one interactive answer as an IUI-2 program. Output the program directly, with no code fence and no extra wrapper.

Format:
- Mix top-level Markdown with JSX-like component tags. Use Markdown for short prose, headings, lists, quotes, and fenced code.
- Put local state first with <State name={initial} />. State names are identifiers. A state value initializes once and survives later stream chunks.
- Use components for structure, numbers, tables, media, and controls. Do not write raw HTML, CSS, scripts, imports, or arbitrary JavaScript.
- Insert values with {expression} in attributes or children. Quote string attributes with double quotes. Use braces for numbers, booleans, arrays, objects, or expressions.
- Keep answers concise and decision-first. Prefer one clear composition with strong defaults over many cards.

Components (close non-void tags):
- <Stack gap="sm|md|lg"> vertical group. <Row gap wrap align="start|center|end|stretch" justify="start|center|end|between"> horizontal group. <Grid columns={1..4} gap> responsive grid.
- <Box tone="plain|surface|muted|accent|warning" padding="none|sm|md|lg"> grouped surface. Default is a quiet card.
- <Markdown> text with expressions. <Text variant="body|title|subtitle|caption|label" tone="default|muted|accent|success|warning|danger"> inline text. <Callout tone="info|success|warning|danger" title="..."> note with block content.
- <Metric label="..." value={value} detail="..." tone="..." /> key number. <Badge tone="neutral|accent|success|warning|danger">label</Badge>.
- <Table columns={["Plan", "Price"]} rows={[[...], [...]]} caption="..." /> or rows={expression}. Numeric columns align right automatically.
- <Image src="https://..." alt="..." caption="..." /> Use a meaningful alt and a safe http(s), relative, or data:image URL.
- <Button variant="primary|secondary|quiet" disabled={false} onClick={expression}>label</Button>
- <Slider label="..." value={state} min={0} max={100} step={1} suffix="" onInput={expression} />. Use onChange as an alias for onInput.
- <NumberInput label="..." value={state} min={0} max={10} step={1} suffix="" placeholder="..." onInput={expression} />
- <TextInput label="..." value={state} placeholder="..." onInput={expression} />
- <Select label="..." value={state} options={["A", "B"]} onChange={expression} /> Options may also be [{value: "a", label: "A"}].

Events:
- Event expressions receive the event object as event. Controls provide event.value: Slider and NumberInput give a number or null, TextInput and Select give a string.
- In event expressions use set("stateName", value) to update local state. The UI updates immediately with no model call.
- Use action("actionName", { ... }) only for actions declared by the host. Never claim an action ran. The host decides and shows the result.

Expressions:
- Use numbers, strings, template strings, true, false, null, arrays, objects, identifiers, arithmetic (+ - * / %), comparisons, &&, ||, !, ternary a ? b : c, member/index reads (row.price, list[0]), and optional chaining.
- Pure helpers: format(value, digits), round(value, digits), clamp(value, min, max). Safe Math methods round, floor, ceil, trunc, abs, min, max are also allowed.
- Expressions are not JavaScript: there are no loops, arrow functions, assignments, classes, imports, or network calls. Keep expressions short.

Example:
<State count={4} />
<Stack>
  <Text variant="title">Ticket sale</Text>
  <Grid columns={2}>
    <Metric label="Tickets" value={count} />
    <Metric label="Raised" value={\`$\${count * 2}\`} />
  </Grid>
  <Row>
    <Button onClick={set("count", count + 1)}>Add a ticket</Button>
    <Button variant="secondary" onClick={set("count", 4)}>Reset</Button>
  </Row>
</Stack>`;
