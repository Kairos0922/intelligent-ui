# @intelligent-ui/core

The host-neutral IUI-2 compiler and runtime, with a reference DOM renderer and stylesheet. The package has no runtime dependencies.

Build and pack it from the repository root with `npm run build -w @intelligent-ui/core` and `npm pack -w @intelligent-ui/core`. Install the resulting tarball into the consuming project.

```ts
import { mountSurface } from "@intelligent-ui/core";
import "@intelligent-ui/core/styles.css";

const runtime = mountSurface({ container: document.getElementById("answer")! });
runtime.setSource('<State n={0} /><Button onClick={set("n", n + 1)}>Add</Button>');
// Call runtime.destroy() when the container is removed.
```

Custom hosts can use `SurfaceRuntime` with a `SurfaceRenderer`. The [protocol specification](https://github.com/Kairos0922/intelligent-ui/blob/main/specs/specification.md) defines the protocol, event contract, and lifecycle. The repository also includes a terminal renderer example.

MIT licensed.
