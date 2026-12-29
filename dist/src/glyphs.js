'use strict';
// Small inline SVG glyphs shared by the pack, skill tree and Mote menu.
// One 24 x 24 grid, stroke only, so every icon takes the colour of its button.
const glyphPaths={
 salve:'<path d="M5 19c0-8 5-13 14-14 0 9-5 14-13 14"/><path d="M5 19c3-4 6-7 10-9"/>',
 air:'<circle cx="12" cy="13" r="7"/><path d="M9 11a3.5 3.5 0 0 1 3-2.2"/><circle cx="18.5" cy="5" r="1.3"/>',
 cell:'<rect x="6" y="3.5" width="12" height="17" rx="3"/><path d="M13 7l-3 5h4l-3 5"/>',
 waves:'<path d="M3 9c3-3 5 3 9 0s6 3 9 0M3 15c3-3 5 3 9 0s6 3 9 0"/>',
 hull:'<path d="M12 3l7 3.5v5c0 4.5-3 7.5-7 9.5-4-2-7-5-7-9.5v-5z"/><path d="M9 11.5l2.2 2.2 4.3-4.2"/>',
 burst:'<path d="M12 3v5M12 16v5M3 12h5M16 12h5M6 6l3 3M15 15l3 3M18 6l-3 3M9 15l-3 3"/>',
 lungs:'<path d="M12 4v8"/><path d="M12 12c-1 4-3 7-6 7-2 0-2-3-1-7 .8-3 2-5 3.5-6 .6-.5 3.5.5 3.5 6"/><path d="M12 12c1 4 3 7 6 7 2 0 2-3 1-7-.8-3-2-5-3.5-6-.6-.5-3.5.5-3.5 6"/>',
 scale:'<path d="M12 4C7 6 4 10 4 15l8 5 8-5c0-5-3-9-8-11z"/><path d="M12 4v16M8 7l4 6 4-6"/>',
 heart:'<path d="M12 20s-8-5-8-11a4.5 4.5 0 0 1 8-2.6A4.5 4.5 0 0 1 20 9c0 6-8 11-8 11z"/><path d="M12 8.5v5M9.5 11h5"/>',
 bolt:'<path d="M13 3L5 14h6l-1 7 8-11h-6z"/>',
 ripple:'<circle cx="8" cy="12" r="3"/><path d="M14 7.5a6 6 0 0 1 0 9M18 4.5a11 11 0 0 1 0 15"/>',
 sonar:'<circle cx="12" cy="12" r="2"/><circle cx="12" cy="12" r="6"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
 swap:'<path d="M5 8h11l-3-3M19 16H8l3 3"/>',
 signal:'<path d="M12 21V12"/><circle cx="12" cy="11" r="1.5"/><path d="M7.5 8.5a6.4 6.4 0 0 1 9 0M4.5 5.5a10.6 10.6 0 0 1 15 0"/>',
 dash:'<path d="M3 8h9M3 12h13M3 16h9"/><path d="M15 6l6 6-6 6"/>',
 lantern:'<path d="M10 3h4M10 3v2h4V3M8 9c0-2.5 1.5-4 4-4s4 1.500 4 4v8H8z"/><path d="M8 17l-1.500 3h11L16 17M12 9v5"/>',
 twin:'<circle cx="8.500" cy="12" r="3.500"/><circle cx="15.500" cy="12" r="3.500"/><path d="M12 4.500v2M12 17.500v2"/>',
 fin:'<path d="M4 15c4-9 10-9 16-5-3 1-5 3-6 7-2-1-3-2-4-2z"/>',
 'suit-tide':'<path d="M3 9c3-3 5 3 9 0s6 3 9 0M3 15c3-3 5 3 9 0s6 3 9 0"/>',
 'suit-breaker':'<path d="M4 8l4-4 4 4 4-4 4 4v6l-8 6-8-6z"/>',
 'suit-arc':'<path d="M14 2L5 14h6l-2 8 10-13h-6z"/>',
 atlas:'<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M5 17a3 3 0 0 1 3-3h11"/>',
 accord:'<circle cx="9" cy="12" r="5"/><circle cx="15" cy="12" r="5"/>',
 forge:'<path d="M4 9h13c0 2-1 3-3 3v3h3v3H8v-3h3v-3C7 12 4 11 4 9z"/><path d="M17 9h3"/>',
 journal:'<path d="M6 3h11v18H6z"/><path d="M9 8h5M9 12h5"/>',
 mote:'<path d="M3 13c3-5 9-6 13-3l5-3v10l-5-3c-4 3-10 2-13-1z"/><circle cx="8" cy="11.500" r=".8"/>',
 pearl:'<circle cx="12" cy="12" r="7"/><path d="M9 9.500a4 4 0 0 1 3-1.500"/>',
 star:'<path d="M12 3l2.600 5.500 6 .8-4.400 4.200 1.100 6-5.300-2.900-5.300 2.900 1.100-6L3.400 9.300l6-.8z"/>',
 lock:'<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
 test:'<path d="M4 18V9M10 18V5M16 18v-7M22 18H2"/>'
};
// Which glyph belongs to which pack item, skill and Mote upgrade.
const glyphOf={
 salve:'salve',air:'air',force:'cell',current:'waves',
 hull:'hull',tidalForce:'burst',
 pressure:'lungs',shell:'scale',stand:'heart',quick:'bolt',impact:'ripple',mark:'sonar',counter:'swap',
 reach:'signal',surge:'dash',beacon:'lantern',bond:'twin',
 lamp:'lantern',fins:'fin',guard:'hull',pulse:'sonar',mend:'heart',zap:'bolt',
 tide:'suit-tide',breaker:'suit-breaker',arc:'suit-arc'
};
function svgGlyph(name,size){
 const key=glyphPaths[name]?name:glyphOf[name]||'star';
 return '<svg class="glyph" viewBox="0 0 24 24"'+(size?' width="'+size+'" height="'+size+'"':'')+' fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'+glyphPaths[key]+'</svg>';
}
