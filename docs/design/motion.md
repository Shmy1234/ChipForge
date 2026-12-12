# Conceptual array choreography

The configuration inspector shows how one output tile moves through an output-stationary PE array. This is an occasional teaching aid opened with Play flow or inspected with Step flow. The diagram uses the selected report point for PE rows, columns and scratchpad capacity. The first layer's output shape comes from the report's batch and first output width. The tile covers the intersection of that shape with the selected array. Dashed cells lie outside the output tile.

| Beat | Frame | What to look for | Source |
| --- | --- | --- | --- |
| Context | Inputs ready | Arrows label the activation, weight and output paths. The caption names the first tile and the output matrix it belongs to. | Conceptual illustration |
| Transformation | Accumulate | The highlighted diagonal shows where operands meet as the wave advances. Previously reached cells keep a blue outline for their local sums. The diagram groups this into readable steps. | Conceptual illustration |
| Resolution | Tile complete | The output path is highlighted once the tile is complete. The final frame holds while the caption explains reuse for the next tile. | Conceptual illustration |

A single timer advances one diagonal every 210 ms. There is no interpolation between checkpoints. Only SVG cell groups, the output stroke and phase text change. Playback holds on completion and can be replayed. Pause retains the exact frame. Step advances once and pauses. Reset or selection of a different configuration returns to Inputs ready. Scrolling away, switching tabs, navigating away or enabling reduced motion cancels the timer. Returning to the diagram requires an explicit Play action. Reduced motion leaves the initial diagram and still-frame Step and Reset available. The controls use native buttons. Manual steps, reset and completion announce the phase without reading every autoplay tick.

The scene is silent and uses SVG and the existing dashboard theme tokens. Configuration changes and keyboard navigation render immediately. The simulator returns outputs and aggregate counts and the report has no per-PE trace. A per-cycle replay, animated benchmark counters and 3D artwork were excluded. The diagram illustrates operand direction and accumulation without showing individual operands, partial-sum values, cycle timing or RTL signals.
