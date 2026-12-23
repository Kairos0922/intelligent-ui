# DSH travel planner

This opt-in DeepSeek Harness plugin demonstrates a three-day Hangzhou itinerary with interactive replanning. The agent calls `plan_trip`. A deterministic planner builds feasible schedules and the shared Intelligent UI renderer displays them in the DSH Web conversation.

All prices, travel times, opening windows, walking distances and reservations are simulated. The example makes no bookings and should not be used as a current travel guide.

## Try it

From the repository root, install dependencies and build the workspaces.

```sh
npm ci
npm run build
dsh plugin --profile web add link:/absolute/path/to/intelligent-ui/examples/dsh-travel-planner
dsh --profile web
```

Restart the Web profile after installing. In a new Standard-mode session, ask

> 请用旅行规划工具安排两个人的杭州三日行程，偏好历史文化，预算 1500 元。第二天有固定预约，请展示可调整的行程。

The tool accepts `focus` values `balanced`, `culture` and `nature`. Choose an interest, scenario, pace and budget in the card. Expand the completed turn and its tool activity in DSH if they are collapsed. The screenshot uses the DSH General setting **Work details → Verbose** to show the complete card. The copy button sends the current summary to the host clipboard action. Clipboard access depends on the host browser.

To remove the example from the Web profile, run

```sh
dsh plugin --profile web remove @intelligent-ui/dsh-travel-planner
```

Restart the profile after removal. If `dsh` is not on PATH on macOS, the Desktop installation may provide the CLI at `/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh`.

## What the planner checks

- Two travelers share simulated group transport and meal costs. Ticket prices are per person.
- Each day starts and ends at the hotel. Travel legs, visit windows, lunch from 12:00 to 13:00, and the final 16:30 departure are included.
- The second-day museum reservation is fixed at 10:00–11:30. A closed reservation produces a conflict.
- Rain excludes outdoor activities on day two. The completed-day scenario locks the standard balanced first day and counts its costs, even when preferences change.
- Each day includes at least one visit. Pace limits daily visits and walking. The budget covers local transport, tickets and meals. Accommodation and travel to and from Hangzhou are excluded.
- Among feasible schedules, the planner prioritizes interest coverage, balanced daily activity counts, indoor and outdoor variety, shorter travel and then lower cost. Equal scores retain deterministic enumeration order.

The tool precomputes the supported combinations. The card switches between those results locally without another model call. For custom dates, venues or arbitrary budgets, extend the planner and its surface data together.

## Verify locally

```sh
npm test
npm run test:dsh-travel
```

The DSH acceptance script installs the plugin into a temporary profile and starts the installed DSH Web with a local fixture model. It verifies the actual tool view, scenario and preference changes, clipboard action payload, infeasible reservations, reload and a second tool call. It intercepts clipboard writes in the isolated browser, so it does not replace the system clipboard. No paid model calls are made.

Set `DSH_BIN` and `CHROME_BIN` to executable paths when automatic discovery does not find them. The script requires pnpm and Chrome or Chromium. It removes the temporary profile and browser data after the run. The local DSH test is opt-in because the repository CI does not have DSH Desktop installed.

To capture a new screenshot during a passing run

```sh
npm run test:dsh-travel -- --screenshot examples/dsh-travel-planner/assets/dsh-web.png
```

![Travel planner in DSH Web](assets/dsh-web.png)

<details>
<summary>Replanned after day one, with rain, a relaxed pace and a ¥1,000 budget</summary>

![Replanned travel itinerary in DSH Web](assets/dsh-web-replanned.png)

</details>

## Source layout

| File | Purpose |
| --- | --- |
| `src/planner.ts` | Simulated places, constraints, route enumeration and ranking |
| `src/surface.ts` | IUI-2 surface and readable itinerary summaries |
| `src/index.ts` | DSH tool registration |
| `src/client.tsx` | Shared DSH surface view registration |
| `test/fixture-model.mjs` | Local deterministic model adapter for acceptance testing |
| `scripts/test-dsh.mjs` | Temporary DSH Web and browser acceptance run |
