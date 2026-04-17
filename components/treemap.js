import { treemap, hierarchy, scaleOrdinal, schemeDark2, treemapSliceDice } from "d3";

function Text({ node, total, idx }) {
    const w = node.x1 - node.x0;
    const h = node.y1 - node.y0;
    if (w < 5 || h < 5) return null;

    const parentVal = node.parent ? node.parent.value : node.value;
    const pct       = parentVal > 0 ? (node.value / parentVal * 100).toFixed(1) : 0;
    const fs     = 9;
    const lh     = fs + 3;
    const clipId = `leaf-clip-${idx}`;

    return (
        <g style={{ pointerEvents: "none", userSelect: "none" }}>
            <defs>
                <clipPath id={clipId}>
                    <rect x={node.x0} y={node.y0} width={w} height={h} />
                </clipPath>
            </defs>
            <text
                clipPath={`url(#${clipId})`}
                x={node.x0 + 4} y={node.y0 + fs + 4}
                fontSize={fs} fill="white"
            >
                {/* Fix 4: space after colon */}
                <tspan x={node.x0 + 4} dy="0">{`${node.data.attr}:${node.data.name}`}</tspan>
                <tspan x={node.x0 + 4} dy={lh}>Value:</tspan>
                <tspan x={node.x0 + 4} dy={lh}>{`${pct}%`}</tspan>
            </text>
        </g>
    );
}

export function TreeMap(props) {
    const { margin, svg_width, svg_height, tree, selectedCell, setSelectedCell } = props;

    const innerWidth  = svg_width  - margin.right;
    const innerHeight = svg_height - margin.top  - margin.bottom;

    if (!tree || !tree.children || tree.children.length === 0) {
        return (
            <svg viewBox={`0 0 ${svg_width} ${svg_height}`} width={svg_width} height={svg_height}>
                <text x={svg_width / 2} y={svg_height / 2} textAnchor="middle" fill="#aaa">
                    Select at least one attribute
                </text>
            </svg>
        );
    }

    let root, leaves;
    try {
        root = hierarchy(tree)
            .sum(d => d.children ? 0 : d.value)
            // Alphabetical sort at all depths: 0<1, Female<Male, No<Yes → consistent ordering
            .sort((a, b) => a.data.name.localeCompare(b.data.name));

        treemap()
            .tile(treemapSliceDice)
            .size([innerWidth, innerHeight])
            .padding(d => d.depth === 0 ? 5 : d.depth === 1 ? 4 : 1)
            (root);

        leaves = root.leaves();
    } catch (e) {
        console.error("TreeMap D3 error:", e);
        return <svg width={svg_width} height={svg_height}><text x="10" y="30" fill="red">{String(e)}</text></svg>;
    }

    const total = root.value;

    const colorDepth = Math.max(1, Math.min(2, root.height - 1));
    const colorNodeMap = new Map();
    root.descendants().forEach(n => {
        if (n.depth === colorDepth && !colorNodeMap.has(n.data.name))
            colorNodeMap.set(n.data.name, n);
    });
    const colorNodes = Array.from(colorNodeMap.values());
    const color = scaleOrdinal(schemeDark2).domain(colorNodes.map(n => n.data.name));

    const getColor = node => {
        let n = node;
        while (n.depth > colorDepth) n = n.parent;
        return color(n.data.name);
    };

    const legendItems = colorNodes.map(n => ({
        label: `${n.data.attr}: ${n.data.name}`,
        color: color(n.data.name),
    }));

    const depth1Nodes    = root.children || [];
    const innerGroupNodes = root.descendants().filter(n => n.depth >= 2 && n.children);

    return (
        <div>
            <div style={{ display: "flex", gap: 20, marginBottom: 8, flexWrap: "wrap" }}>
                {legendItems.map((item, i) => (
                    <div key={i} style={{ display: "flex", alignItems: "center", gap: 6 }}>
                        <div style={{ width: 20, height: 20, backgroundColor: item.color, flexShrink: 0 }} />
                        <span style={{ fontSize: 16 }}>{item.label}</span>
                    </div>
                ))}
            </div>

            <svg
                viewBox={`0 0 ${svg_width} ${svg_height}`}
                preserveAspectRatio="xMidYMid meet"
                width={svg_width} height={svg_height}
                style={{ width: "100%", height: "auto" }}
            >
                <g transform="translate(0,5)">

                    <rect x={0} y={0} width={innerWidth} height={innerHeight} fill="white" />

                    {/* Layer 1: filled leaf rectangles */}
                    {leaves.map((node, i) => (
                        <rect
                            key={i}
                            x={node.x0} y={node.y0}
                            width={node.x1 - node.x0} height={node.y1 - node.y0}
                            fill={getColor(node)}
                            opacity={0.85}
                            style={{ cursor: "pointer" }}
                            onMouseEnter={e => e.currentTarget.setAttribute("fill", "red")}
                            onMouseLeave={e => e.currentTarget.setAttribute("fill", getColor(node))}
                        />
                    ))}

                    {/* Layer 2: depth-1 watermarks — rendered before leaf text so text stays on top */}
                    {depth1Nodes.map((node, i) => {
                        const gw = node.x1 - node.x0;
                        const gh = node.y1 - node.y0;
                        const label       = `${node.data.attr}: ${node.data.name}`;
                        const isLandscape = gw >= gh;
                        const wmSize = isLandscape
                            ? Math.min((gw * 0.85) / (label.length * 0.6), gh * 0.35, 44)
                            : Math.min((gh * 0.85) / (label.length * 0.6), gw * 0.72, 44);
                        const rotation = isLandscape ? 0 : -90;
                        const cx = (node.x0 + node.x1) / 2;
                        const cy = (node.y0 + node.y1) / 2;
                        const clipId = `d1-wm-${i}`;
                        if (wmSize <= 8) return null;
                        return (
                            <text
                                key={`wm-${i}`}
                                x={cx} y={cy}
                                fontSize={wmSize}
                                fill="white" fillOpacity={0.22}
                                textAnchor="middle" dominantBaseline="middle"
                                transform={`rotate(${rotation}, ${cx}, ${cy})`}
                                style={{ pointerEvents: "none", userSelect: "none" }}
                            >
                                {label}
                            </text>
                        );
                    })}

                    {/* Layer 3: leaf text labels */}
                    {leaves.map((node, i) => (
                        <Text key={`t-${i}`} node={node} total={total} idx={i} />
                    ))}

                    {/* Layer 4a: depth-1 dark borders */}
                    {depth1Nodes.map((node, i) => (
                        <rect
                            key={`d1-${i}`}
                            x={node.x0} y={node.y0}
                            width={node.x1 - node.x0} height={node.y1 - node.y0}
                            fill="none" stroke="#333" strokeWidth={1.5}
                            style={{ pointerEvents: "none" }}
                        />
                    ))}

                    {/* Layer 3b: depth-2+ white inner borders */}
                    {innerGroupNodes.map((node, i) => (
                        <rect
                            key={`ig-${i}`}
                            x={node.x0} y={node.y0}
                            width={node.x1 - node.x0} height={node.y1 - node.y0}
                            fill="none" stroke="white"
                            strokeWidth={node.depth === 2 ? 2 : 1}
                            style={{ pointerEvents: "none" }}
                        />
                    ))}

                </g>
            </svg>
        </div>
    );
}
