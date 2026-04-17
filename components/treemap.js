import { treemap, hierarchy, scaleOrdinal, schemeDark2 } from "d3";

function Text({ node, total, idx }) {
    const w = node.x1 - node.x0;
    const h = node.y1 - node.y0;
    if (w < 25 || h < 15) return null;

    const parentVal = node.parent ? node.parent.value : node.value;
    const pct       = parentVal > 0 ? (node.value / parentVal * 100).toFixed(1) : 0;
    const fs     = Math.min(12, w / 7);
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
                <tspan x={node.x0 + 4} dy="0">{`${node.data.attr}:${node.data.name}`}</tspan>
                <tspan x={node.x0 + 4} dy={lh}>{`Value: ${pct}%`}</tspan>
            </text>
        </g>
    );
}

export function TreeMap(props) {
    const { margin, svg_width, svg_height, tree, selectedCell, setSelectedCell } = props;

    // Use no left margin so the chart aligns with the legend above it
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
            .sort((a, b) => b.value - a.value);

        // Tiered padding creates the "box within box" nesting feel:
        //   depth-0 → 5 px gap between depth-1 siblings  (outermost level, shown as dark-border gap)
        //   depth-1 → 4 px gap between depth-2 siblings  (middle level, shown as white gap)
        //   depth-2 → 1 px gap between leaf siblings     (innermost, thin white line)
        treemap()
            .size([innerWidth, innerHeight])
            .padding(d => d.depth === 0 ? 5 : d.depth === 1 ? 4 : 1)
            (root);

        leaves = root.leaves();
    } catch (e) {
        console.error("TreeMap D3 error:", e);
        return <svg width={svg_width} height={svg_height}><text x="10" y="30" fill="red">{String(e)}</text></svg>;
    }

    const total = root.value;

    // Color by depth-2 (second attribute) for ≥3 levels, else depth-1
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

    // depth-1 nodes always get a dark border + watermark (even when they are leaves)
    const depth1Nodes = root.children || [];
    // depth-2+ non-leaf nodes get white inner borders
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
                <g transform={`translate(0,5)`}>

                    {/* White background so padding gaps appear as white space */}
                    <rect x={0} y={0} width={innerWidth} height={innerHeight} fill="white" />

                    {/* Layer 1: filled leaf rectangles */}
                    {leaves.map((node, i) => {
                        const isSelected = selectedCell && selectedCell === node.data;
                        return (
                            <rect
                                key={i}
                                x={node.x0} y={node.y0}
                                width={node.x1 - node.x0} height={node.y1 - node.y0}
                                fill={getColor(node)}
                                opacity={selectedCell ? (isSelected ? 1 : 0.4) : 0.85}
                                style={{ cursor: "pointer" }}
                                onClick={() => setSelectedCell(isSelected ? null : node.data)}
                                onMouseEnter={e => e.currentTarget.setAttribute("fill", "red")}
                                onMouseLeave={e => e.currentTarget.setAttribute("fill", getColor(node))}
                            />
                        );
                    })}

                    {/* Layer 2: leaf text labels */}
                    {leaves.map((node, i) => (
                        <Text key={`t-${i}`} node={node} total={total} idx={i} />
                    ))}

                    {/* Layer 3a: depth-1 dark borders + rotated watermarks (always, even for leaves) */}
                    {depth1Nodes.map((node, i) => {
                        const gw = node.x1 - node.x0;
                        const gh = node.y1 - node.y0;
                        const cx = (node.x0 + node.x1) / 2;
                        const cy = (node.y0 + node.y1) / 2;
                        const label    = `${node.data.attr}:${node.data.name}`;
                        // Landscape (wide): horizontal text — fit label length in width
                        // Portrait  (tall):  vertical text  — fit label length in height
                        const isLandscape = gw >= gh;
                        const wmSize = isLandscape
                            ? Math.min((gw * 0.85) / (label.length * 0.6), gh * 0.72, 44)
                            : Math.min((gh * 0.85) / (label.length * 0.6), gw * 0.72, 44);
                        const rotation = isLandscape ? 0 : -90;
                        const clipId = `d1-clip-${i}`;
                        return (
                            <g key={`d1-${i}`} style={{ pointerEvents: "none" }}>
                                <rect
                                    x={node.x0} y={node.y0} width={gw} height={gh}
                                    fill="none" stroke="#333" strokeWidth={1.5}
                                />
                                {wmSize > 8 && (
                                    <>
                                        <defs>
                                            <clipPath id={clipId}>
                                                <rect x={node.x0} y={node.y0} width={gw} height={gh} />
                                            </clipPath>
                                        </defs>
                                        <text
                                            clipPath={`url(#${clipId})`}
                                            x={cx} y={cy}
                                            fontSize={wmSize}
                                            fill="#000" fillOpacity={0.2}
                                            textAnchor="middle" dominantBaseline="middle"
                                            transform={`rotate(${rotation}, ${cx}, ${cy})`}
                                            style={{ userSelect: "none" }}
                                        >
                                            {label}
                                        </text>
                                    </>
                                )}
                            </g>
                        );
                    })}

                    {/* Layer 3b: depth-2+ white inner borders (only non-leaf groups) */}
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
