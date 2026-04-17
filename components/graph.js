import {useEffect, useRef} from 'react';
import * as d3 from 'd3';
import { getNodes } from '../utils/getNodes';
import { getLinks } from '../utils/getLinks';
import {drag} from '../utils/drag';


export function Graph(props) {
        const { margin, svg_width, svg_height, data } = props;

        const nodes = getNodes({rawData: data});
        const links = getLinks({rawData: data});

        const width = svg_width - margin.left - margin.right;
        const height = svg_height - margin.top - margin.bottom;

        const lineWidth = d3.scaleLinear().range([2, 6]).domain([d3.min(links, d => d.value), d3.max(links, d => d.value)]);
        const radius = d3.scaleLinear().range([10, 50])
                .domain([d3.min(nodes, d => d.value), d3.max(nodes, d => d.value)]);
        const color = d3.scaleOrdinal().range(d3.schemeCategory10).domain(nodes.map( d => d.name));

        const d3Selection = useRef();
        const tooltipRef = useRef();

        useEffect( ()=>{
            let g = d3.select(d3Selection.current);
            g.selectAll("*").remove();

            const tooltip = d3.select(tooltipRef.current);
            let isDragging = false;
            d3.select(window).on("mouseup.graph", () => { isDragging = false; });

            const simulation =  d3.forceSimulation(nodes)
                .force("link", d3.forceLink(links).id(d => d.name).distance(d => 20/d.value))
                .force("charge", d3.forceManyBody())
                .force("centrer", d3.forceCenter(width/2, height/2))
                .force("y", d3.forceY([height/2]).strength(0.02))
                .force("collide", d3.forceCollide().radius(d => radius(d.value)+20))
                .tick(3000);

            const link = g.append("g")
                .attr("stroke", "#999")
                .attr("stroke-opacity", 0.6)
                .selectAll("line")
                .data(links)
                .join("line")
                .attr("stroke-width", d => lineWidth(d.value));

            const node = g.append("g")
                .attr("stroke", "#fff")
                .attr("stroke-width", 1.5)
                .selectAll("circle")
                .data(nodes)
                .enter();

            const point = node.append("circle")
                .attr("r", d => radius(d.value))
                .attr("fill", d => color(d.name))
                .call(drag(simulation))
                .on("mouseover", function(event, d) {
                    tooltip
                        .style("visibility", "visible")
                        .style("left", (event.clientX + 12) + "px")
                        .style("top", (event.clientY + 12) + "px")
                        .text(d.name);
                })
                .on("mousemove", function(event) {
                    if (!isDragging) {
                        tooltip
                            .style("left", (event.clientX + 12) + "px")
                            .style("top", (event.clientY + 12) + "px");
                    }
                })
                .on("mousedown", function() { isDragging = true; })
                .on("mouseout", function() {
                    tooltip.style("visibility", "hidden");
                });

            simulation.on("tick", () => {
                link
                    .attr("x1", d => d.source.x)
                    .attr("y1", d => d.source.y)
                    .attr("x2", d => d.target.x)
                    .attr("y2", d => d.target.y);

                point
                    .attr("cx", d => d.x)
                    .attr("cy", d => d.y);
            });

            // Legend
            const legendPadding = 10;
            const legendItemHeight = 22;
            const legendCircleR = 7;
            const legend = g.append("g")
                .attr("transform", `translate(${legendPadding}, ${legendPadding})`);

            const legendItems = legend.selectAll(".legend-item")
                .data(nodes)
                .enter()
                .append("g")
                .attr("class", "legend-item")
                .attr("transform", (_, i) => `translate(${legendPadding}, ${legendPadding + i * legendItemHeight + legendItemHeight / 2})`);

            legendItems.append("rect")
                .attr("x", -legendCircleR)
                .attr("y", -legendCircleR)
                .attr("width", legendCircleR * 2)
                .attr("height", legendCircleR * 2)
                .attr("fill", d => color(d.name));

            legendItems.append("text")
                .attr("x", legendCircleR + 6)
                .attr("y", 4)
                .style("font-size", "12px")
                .style("fill", "#333")
                .attr("stroke", "none")
                .text(d => d.name);

        }, [width, height])


        return (
            <div style={{ position: "relative" }}>
                <svg
                    viewBox={`0 0 ${svg_width} ${svg_height}`}
                    preserveAspectRatio="xMidYMid meet"
                    style={{ width: "100%", height: "100%" }}
                >
                    <g ref={d3Selection} transform={`translate(${margin.left}, ${margin.top})`}></g>
                </svg>
                <div
                    ref={tooltipRef}
                    style={{
                        position: "fixed",
                        visibility: "hidden",
                        background: "white",
                        color: "black",
                        border: "1px solid #ccc",
                        padding: "4px 10px",
                        borderRadius: "4px",
                        fontSize: "13px",
                        pointerEvents: "none",
                    }}
                />
            </div>
        );
    };
