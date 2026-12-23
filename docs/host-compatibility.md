# Host compatibility

IUI-2 supplies source, Surface IR and a renderer contract. Each host must integrate tool registration, rendering, actions and lifecycle management.

## Current coverage

| Target | Integration | Evidence |
| --- | --- | --- |
| DeepSeek Harness | Packaged DSH binding | Registration and browser checks, plus the travel example in local DSH Web with a fixture model. Live model behavior remains unverified. |
| MCP Apps | Private server and web view using the MCP Apps SDK | In-memory MCP client tests and a Chrome test with a local SDK bridge. No external host product has been verified. |
| Terminal | Example renderer | Deterministic tests cover linear text output and fallbacks. This is a rendering example. |

MCP Apps defines the tool and UI resource integration. The server returns text as a fallback and the view sends selection messages through the host bridge. A host that only implements MCP tools receives the text result.

## A2UI assessment

The [A2UI v0.9 evolution guide](https://github.com/a2ui-project/a2ui/blob/main/specification/v0_9/docs/evolution_guide.md) and [basic catalog](https://a2ui.org/specification/v0_9/catalogs/basic/catalog.json) describe a separate declarative protocol and component catalog. Compatibility requires a translation and conformance work.

| IUI-2 concept | Candidate A2UI mapping | Work remaining |
| --- | --- | --- |
| Stack and Row | Column and Row | Translate child references and layout properties. |
| Text | Text | Map variants and content formatting. |
| Box | Card | Review spacing and visual differences. |
| TextInput and NumberInput | TextField | Map data bindings, numeric conversion and validation. |
| Button and action | Button and action | Translate action payloads and host handling. |
| Table, Grid, Show and Each | Catalog extension or expanded components | Define a representation for dynamic collections and conditions. |

A converter would also need stable component IDs, data model path translation, expression handling and streaming update rules. The mapping is an assessment. No A2UI adapter or conformance claim is included. Validate against the chosen catalog and an actual A2UI host before shipping one.

## Adding a host

Start with the [integration guide](../README.md#integrate-another-agent-host). Test rendering, text fallback, input updates, action delivery, cancellation and teardown in the target product. Record host versions and results before claiming support.
