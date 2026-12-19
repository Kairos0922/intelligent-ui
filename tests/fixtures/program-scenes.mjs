/** Deterministic IUI-2 benchmark scenes shared by unit and browser tests. */
import { WATCH_IMAGE } from "./watch-image.mjs";

export const PROGRAM_SCENES = [
  {
    id: "weather",
    title: "Weather comparison",
    source: `<State city={"Lisbon"} weather={{ Lisbon: { high: 24, low: 15, rain: 10, label: "Mild and dry", days: [["Mon", 24, 15, "Sunny"], ["Tue", 25, 16, "Sunny"], ["Wed", 22, 14, "Breezy"]] }, Oslo: { high: 8, low: 1, rain: 55, label: "Cold with showers", days: [["Mon", 7, 0, "Snow"], ["Tue", 8, 1, "Showers"], ["Wed", 9, 2, "Cloudy"]] } }} />
# Weather comparison
<Text variant="title">{weather[city].label}</Text>
<Row>
  <Metric label="City" value={city} />
  <Metric label="High" value={\`\${weather[city].high}°C\`} />
  <Metric label="Low" value={\`\${weather[city].low}°C\`} />
  <Metric label="Rain chance" value={\`\${weather[city].rain}%\`} tone="accent" />
</Row>
<Select label="City" value={city} options={["Lisbon", "Oslo"]} onChange={set("city", event.value)} />
<Table columns={["Day", "High", "Low", "Sky"]} rows={weather[city].days} caption={\`Three-day outlook for \${city}\`} />
<Callout tone={weather[city].rain > 30 ? "warning" : "success"} title="Packing note">Lisbon needs sunglasses. Oslo needs a warm rain layer.</Callout>`,
  },
  {
    id: "recipe",
    title: "Recipe scaling calculator",
    source: `<State servings={4} />
# Yogurt flatbread
<Text tone="muted">A quick stovetop bread for {servings} servings.</Text>
<NumberInput label="Servings" value={servings} min={1} max={12} step={1} suffix="people" onInput={set("servings", clamp(event.value || 4, 1, 12))} />
<Grid columns={2}>
  <Metric label="Flour" value={\`\${format(240 * servings / 4, 0)} g\`} detail="Plain or bread flour" />
  <Metric label="Yogurt" value={\`\${format(160 * servings / 4, 0)} g\`} detail="Full fat" />
  <Metric label="Baking powder" value={\`\${format(2 * servings / 4, 1)} tsp\`} />
  <Metric label="Salt" value={\`\${format(1 * servings / 4, 1)} tsp\`} />
</Grid>
<Table columns={["Ingredient", "Amount"]} rows={[["Flour", \`\${format(240 * servings / 4, 0)} g\`], ["Yogurt", \`\${format(160 * servings / 4, 0)} g\`], ["Baking powder", \`\${format(2 * servings / 4, 1)} tsp\`], ["Salt", \`\${format(1 * servings / 4, 1)} tsp\`]]} />
<Callout tone="info" title="Method"><Markdown>Whisk the dry ingredients. Add the yogurt and knead for 2 minutes. Rest the dough for 10 minutes, then cook in a hot dry pan.</Markdown></Callout>`,
  },
  {
    id: "sunset",
    title: "Sunset simulator",
    source: `<State month={6} times={["16:55", "17:45", "18:25", "19:45", "20:45", "21:30", "21:25", "20:35", "19:20", "18:10", "17:10", "16:40"]} />
# Sunset simulator
<Text variant="subtitle">See how the sunset shifts through the year.</Text>
<Slider label="Month" value={month} min={1} max={12} step={1} onInput={set("month", event.value)} />
<Row>
  <Metric label="Approximate sunset" value={times[month - 1]} tone="accent" />
  <Metric label="Daylight" value={month >= 5 && month <= 8 ? "Long evenings" : month <= 2 || month >= 11 ? "Early dusk" : "Changing light"} />
  <Metric label="Month number" value={month} />
</Row>
<Row>
  <Button variant="secondary" onClick={set("month", 6)}>Jump to June</Button>
  <Button variant="secondary" onClick={set("month", 12)}>Jump to December</Button>
</Row>
<Callout tone={month >= 5 && month <= 8 ? "success" : "info"} title="Best time to walk">June and July stretch the evening light. December evenings start early, so plan a midday walk.</Callout>`,
  },
  {
    id: "watch",
    title: "Watch explainer",
    source: `<State note={"spring"} />
# How a mechanical watch keeps time
A mechanical watch stores energy in a wound mainspring. That energy turns a gear train and escapes in small, regular steps.
<Badge tone="accent">Automatic movement</Badge>
<Image src="${WATCH_IMAGE}" alt="Small diagram of a watch movement with a mainspring barrel, gear train, and balance wheel" caption="Mainspring barrel, gear train, and balance wheel" />
<Grid columns={2}>
  <Metric label="Power reserve" value="42 hours" detail="Fully wound" />
  <Metric label="Frequency" value="28,800 vph" detail="4 Hz" />
</Grid>
<Callout tone="info" title="Key idea">The balance wheel swings back and forth. The escapement lets the gear train move one tooth at a time.</Callout>
<Select label="Focus part" value={note} options={[{ value: "spring", label: "Mainspring" }, { value: "train", label: "Gear train" }, { value: "balance", label: "Balance wheel" }]} onChange={set("note", event.value)} />
<Text tone="muted">{note === "spring" ? "The mainspring stores the winding energy." : note === "train" ? "The gear train carries energy to the hands." : "The balance wheel sets the beat."}</Text>`,
  },
  {
    id: "filter",
    title: "Filter-linked data",
    source: `<State category={"all"} plans={{ all: [["Starter", 12, "Solo"], ["Team", 29, "Shared"], ["Studio", 59, "Agencies"]], work: [["Team", 29, "Shared"], ["Studio", 59, "Agencies"]], travel: [["Starter", 12, "Solo"]] }} />
# Choose a plan
<Select label="Show plans for" value={category} options={[{ value: "all", label: "All plans" }, { value: "work", label: "Work" }, { value: "travel", label: "Travel" }]} onChange={set("category", event.value)} />
<Grid columns={2}>
  <Metric label="Plans shown" value={plans[category].length} tone="accent" />
  <Metric label="Current filter" value={category} />
</Grid>
<Table columns={["Plan", "Monthly", "Best for"]} rows={plans[category]} caption="Prices in USD" />
<Row>
  <Button onClick={set("category", "all")}>Show all</Button>
  <Button variant="secondary" onClick={action("copy_plan", { category: category })}>Copy current filter</Button>
</Row>`,
  },
];
