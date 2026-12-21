// Thaleon speaker case: a round speaker like an Echo, for
//   Raspberry Pi 4 Model B
//   Seeed reSpeaker XVF3800 USB 4-mic array (round board, 99 mm; plugs and buttons sit on its underside edge)
//   CQRobot 3 W 4 ohm speaker, 70 x 31 mm, JST-PH2.0 plug
//
// Three printed parts, no glue, no screws:
//   base  - bottom plate with the Pi's standoffs; twist-locks into the body and only fits one way round
//   body  - the tube: woven-look grille all around, speaker cradle with spring fingers, power hole
//   top   - translucent cap: clamps the mic board, the light ring glows through it, sound tunnels to the 4 mics
//
// Print base + body in matte PLA/PETG (any colour), the top in translucent ("natural"/"clear") PETG.
// Render one part:   openscad -D 'part="body"' -o body.stl thaleon_case.scad
// part = "base" | "body" | "top" | "all" (assembled) | "exploded" | "section"

part = "exploded";
$fn = 128;

// ---------------------------------------------------------------- sizes (mm)
D       = 132;          // outside diameter
WALL    = 2.6;
R       = D / 2;
RI      = R - WALL;     // inside radius (63.4): 14 mm of room for plugs at the mic board's edge
H_BODY  = 130;          // tube height
FIT     = 0.3;          // clearance per side where parts slide into each other

// Mic board (reSpeaker XVF3800), measured from Seeed's board photos. Angles seen from above:
// 0 = right, 90 = front (speaker side), -90 = back (power hole).
BOARD_D   = 99.0;
BOARD_PCB = 1.6;
BOARD_ROT = 0;          // the board's USB-C points to the back, where the cable runs down to the Pi
LEDGE_Z   = H_BODY - 8; // underside of the board
MIC_R     = 47.0;       // the 4 microphones (66 mm apart)
MIC_A     = [45, 135, 225, 315];
LED_R     = 41.0;       // the 12 colour LEDs
// On the board's underside edge: USB-C (-90), headphone jack (-69), speaker plug (-160),
// mute button (180), reset button (0). Nothing touches the board edge in PLUG_ZONE.
PLUG_ZONE  = [-178, -52];
SHELF_ARCS = [[9, 36], [54, 126], [144, 171], [-36, -9]];   // where the board rests: between mics and buttons
FEET_A     = [22, 90, 157, -22];                            // where the top cap holds it down (above the shelf)

// Raspberry Pi 4 Model B (85 x 56), power-port edge towards the back wall
PI_L = 85; PI_W = 56;
PI_X0 = -47;            // left edge (the end without USB-A ports)
PI_Y0 = -40;            // power-port edge
PI_HOLES = [[3.5, 3.5], [61.5, 3.5], [3.5, 52.5], [61.5, 52.5]];
PI_POWER_X = 3.5 + 7.7; // USB-C power port centre, from the left edge
BASE_T = 3;
STANDOFF_H = 6;
PI_Z = BASE_T + STANDOFF_H;
POWER_ANGLE = atan2(-sqrt(RI * RI - pow(PI_X0 + PI_POWER_X, 2)), PI_X0 + PI_POWER_X);

// CQRobot speaker standing on its short side, cone against the front wall
SPK_W = 33; SPK_H = 73; SPK_D = 22;   // room for it (the speaker is 70 x 31 x about 17)
SPK_Z = 30;

LUGS = [[60, 12], [180, 15], [300, 18]];  // twist-lock lugs: angle, width in mm (all different: fits one way only)
TWIST = 14;

// grille: round holes in a staggered grid on a band that sits 0.5 mm lower than the smooth top and bottom
PERF_N    = 116;        // holes per row
PERF_D    = 2.5;
PERF_Z0   = 24;         // first row
PERF_PITCH= 3.1;
PERF_ROWS = 28;
RECESS    = 0.5;
REC_Z0 = PERF_Z0 - 3.4;
REC_Z1 = PERF_Z0 + (PERF_ROWS - 1) * PERF_PITCH + 3.4;

// ---------------------------------------------------------------- helpers
module arc(r1, r2, a1, a2, h) {
    rotate(a1) rotate_extrude(angle = a2 - a1, $fn = 256) translate([r1, 0]) square([r2 - r1, h]);
}

module rounded_disc(r, h, er) {
    hull() {
        cylinder(r = r, h = h - er);
        translate([0, 0, h - er]) rotate_extrude() translate([r - er, 0]) circle(er);
    }
}

function deg(mm, r) = mm / r * 180 / PI;

// ---------------------------------------------------------------- base
module base() {
    r = RI - FIT;
    difference() {
        union() {
            cylinder(r = r, h = BASE_T);
            arc(r - 2, r, 0, 360, BASE_T + 5);
            for (l = LUGS) translate([0, 0, BASE_T + 1.5]) rotate(l[0] - TWIST - deg(l[1], RI) / 2)
                rotate_extrude(angle = deg(l[1], RI), $fn = 256) polygon([[r - 1, 0], [RI + 0.9, 1.2], [RI + 0.9, 3], [r - 1, 3]]);
            // Pi standoffs with locating pins (the pins go through the Pi's 2.7 mm holes)
            translate([PI_X0, PI_Y0, 0]) for (p = PI_HOLES) translate([p[0], p[1], 0]) {
                cylinder(d = 6.5, h = PI_Z, $fn = 32);
                cylinder(d = 2.4, h = PI_Z + 3, $fn = 20);
                translate([0, 0, PI_Z + 3]) cylinder(d1 = 2.4, d2 = 1.6, h = 1, $fn = 20);
            }
        }
        // rubber feet pockets (10 mm self-adhesive bumpers)
        for (a = [45, 135, 225, 315]) rotate(a) translate([R - 18, 0, -0.01]) cylinder(d = 11, h = 1.0, $fn = 40);
        // air in under the Pi (warm air leaves through the grille)
        for (x = [-28 : 7 : 28]) translate([x - 2, PI_Y0 + 28, -1]) hull() {
            translate([0, -16, 0]) cylinder(d = 3.2, h = 10, $fn = 16);
            translate([0, 16, 0]) cylinder(d = 3.2, h = 10, $fn = 16);
        }
        // arrow under the base pointing at the power hole
        rotate(POWER_ANGLE) translate([R - 32, 0, -0.01]) linear_extrude(0.6) polygon([[0, -5], [0, 5], [8, 0]]);
    }
}

// ---------------------------------------------------------------- body
module grille() {
    // small round holes, every other row shifted half a step: reads like the mesh on a hi-fi speaker
    for (row = [0 : PERF_ROWS - 1]) for (i = [0 : PERF_N - 1])
        rotate((i + (row % 2) / 2) * 360 / PERF_N)
            translate([RI - 1, 0, PERF_Z0 + row * PERF_PITCH]) rotate([0, 90, 0]) rotate(22.5)
                cylinder(d = PERF_D, h = WALL + 2, $fn = 8);
    // the grille band sits a little lower than the smooth bands above and below it
    rotate_extrude($fn = 256) polygon([[R - RECESS, REC_Z0 + 1.5], [R + 1, REC_Z0], [R + 1, REC_Z1], [R - RECESS, REC_Z1 - 1.5]]);
}

module speaker_cradle() {
    yf = sqrt(RI * RI - pow(SPK_W / 2, 2)) - 0.2;  // where the speaker's face touches the curved wall
    yb = yf - SPK_D;
    translate([0, 0, SPK_Z - 2]) difference() {
        union() {
            for (s = [-1, 1]) translate([s * (SPK_W / 2 + 1) - 1, yb - 2, 0]) cube([2, RI - yb + 2, SPK_H + 2]);
            translate([-SPK_W / 2 - 2, yb - 2, 0]) cube([SPK_W + 4, RI - yb + 2, 2]);
            // two spring fingers rising from the floor and leaning forward: they push the speaker
            // against the grille whatever its depth (14-21 mm)
            for (x = [-9, 3]) translate([x, yb - 1, 1]) rotate([-16, 0, 0]) cube([6, 1.4, 34]);
            // top bar joining the side walls
            translate([-SPK_W / 2 - 2, yb - 2, SPK_H]) cube([SPK_W + 4, 2, 2]);
        }
        difference() { cylinder(r = RI + 5, h = SPK_H + 10); translate([0, 0, -1]) cylinder(r = RI - 0.01, h = SPK_H + 12); }
    }
}

module body() {
    difference() {
        union() {
            difference() {
                hull() {
                    translate([0, 0, 2]) cylinder(r = R, h = H_BODY - 2.6);
                    cylinder(r = R - 2, h = 2);
                    cylinder(r = R - 0.6, h = H_BODY);
                }
                translate([0, 0, -1]) cylinder(r = RI, h = H_BODY + 2);
            }
            // shelf the mic board rests on, with a lip that centres it
            rotate(BOARD_ROT) for (a = SHELF_ARCS) {
                translate([0, 0, LEDGE_Z - 2]) arc(BOARD_D / 2 - 2.6, RI + 0.5, a[0], a[1], 2);
                translate([0, 0, LEDGE_Z - 2]) arc(BOARD_D / 2 + 0.7, RI + 0.5, a[0], a[1], 2 + BOARD_PCB + 1.2);
                // a sloped rib under each shelf, so it prints without support and stays flat
                rotate((a[0] + a[1]) / 2) translate([0, 0, LEDGE_Z - 2]) hull() {
                    translate([BOARD_D / 2 - 2.6, -1, 0]) cube([RI - BOARD_D / 2 + 3, 2, 0.01]);
                    translate([RI - 0.5, -1, -14]) cube([1, 2, 0.01]);
                }
            }
            speaker_cradle();
            // small ribs inside the rim: hold the top cap snugly
            for (a = [20 : 60 : 359]) rotate(a) translate([RI, 0, H_BODY - 5]) cylinder(r = 0.55, h = 5, $fn = 12);
        }
        grille();
        // power hole at the back, straight in line with the Pi's USB-C port: 16 x 10 mm, room for the official supply's plug
        translate([PI_X0 + PI_POWER_X, PI_Y0 + 4, PI_Z + 3.2]) rotate([90, 0, 0]) hull() {
            translate([-3, 0, 0]) cylinder(d = 10, h = 40, $fn = 40);
            translate([3, 0, 0]) cylinder(d = 10, h = 40, $fn = 40);
        }
        // small notch inside the rim: the mic board's USB-C plug points here
        rotate(BOARD_ROT - 90) translate([RI - 0.8, -1.5, H_BODY - 3]) cube([1.6, 3, 4]);
        // twist-lock: a slot up from the bottom, then a channel sideways
        for (l = LUGS) {
            w = deg(l[1] + 1.2, RI);
            translate([0, 0, -1]) arc(RI - 1, RI + 1.3, l[0] - w / 2, l[0] + w / 2, BASE_T + 6);
            translate([0, 0, BASE_T + 1.1]) arc(RI - 1, RI + 1.3, l[0] - TWIST - w / 2, l[0] + w / 2, 3.8);
        }
    }
}

// ---------------------------------------------------------------- top cap (translucent)
TOP_H = 11;
CAP_ROUND = 2.5;        // the soft 45-degree edge around the top
CAP_SLOPE = 3;
MIC_GAP = 1.8;          // the sound tunnels stop this far above the board

module cap_outline() {
    // profile: flat top, soft 45-degree edge, straight side, small rounded corner at the bottom
    // that meets the body's rim chamfer in a thin shadow line
    hull() {
        translate([-1, 0]) square([1, TOP_H]);
        translate([R - 0.8, 0.8]) circle(0.8, $fn = 24);
        translate([R - CAP_ROUND, TOP_H - CAP_ROUND - CAP_SLOPE]) circle(CAP_ROUND, $fn = 48);
        translate([R - CAP_ROUND - CAP_SLOPE, TOP_H - CAP_ROUND]) circle(CAP_ROUND, $fn = 48);
        square([1, 0.01]);
    }
}

module top() {
    roof = 2.2;
    drop = H_BODY - (LEDGE_Z + BOARD_PCB);       // from the rim down to the board's top face (6.4)
    rin = RI - FIT - 1.8;
    difference() {
        union() {
            rotate_extrude($fn = 256) intersection() { cap_outline(); square([R + 1, TOP_H + 1]); }
            // skirt that slides into the tube
            translate([0, 0, -drop + 0.6]) difference() {
                cylinder(r = RI - FIT, h = drop - 0.6 + 0.01);
                translate([0, 0, -1]) cylinder(r = rin, h = 20);
            }
            // feet that hold the board's outer rim down onto the shelf (between the microphones)
            rotate(BOARD_ROT) for (a = FEET_A) translate([0, 0, -drop + 0.15]) arc(BOARD_D / 2 - 2.4, rin + 0.5, a - 6, a + 6, drop);
        }
        // the skirt must not touch the plugs at the board's edge
        rotate(BOARD_ROT) translate([0, 0, -drop - 1]) arc(BOARD_D / 2 - 3, RI + 1, PLUG_ZONE[0], PLUG_ZONE[1], drop + 1.6);
        // inside: room above the board; a thinner roof over the light ring so it glows through
        translate([0, 0, -0.01]) cylinder(r = rin, h = TOP_H - roof);
        translate([0, 0, TOP_H - roof - 0.01]) arc(LED_R - 5, LED_R + 5, 0, 360, 1.0);
        // microphone holes
        rotate(BOARD_ROT) for (a = MIC_A) rotate(a) translate([MIC_R, 0, 0]) cylinder(d = 2.4, h = 40, $fn = 24);
    }
    // sound tunnels from each hole down to just above its microphone (so the mics hear the room, not the inside)
    rotate(BOARD_ROT) for (a = MIC_A) rotate(a) translate([MIC_R, 0, -drop + MIC_GAP]) difference() {
        cylinder(d = 7, h = drop - MIC_GAP + TOP_H - roof + 0.01, $fn = 32);
        translate([0, 0, -1]) cylinder(d = 3.6, h = drop - MIC_GAP + TOP_H - roof + 1, $fn = 24);
    }
}

// ---------------------------------------------------------------- stand-ins for the pictures
module pi_board() {
    translate([PI_X0, PI_Y0, PI_Z]) {
        color("#1d7a3c") cube([PI_L, PI_W, 1.6]);
        color("#c8c8c8") translate([PI_L - 17 + 2.5, 2, 1.6]) cube([17, 52, 14]);      // USB-A + Ethernet
        color("#c8c8c8") translate([PI_POWER_X - 4.5, -1, 1.6]) cube([9, 7.5, 3.3]);   // USB-C power
    }
}
module speaker_part() {
    yf = sqrt(RI * RI - pow(SPK_W / 2, 2)) - 0.2;
    color("#1b1b1b") translate([-31 / 2, yf - 17, SPK_Z]) cube([31, 17, 70]);
}
module mic_board() {
    rotate(BOARD_ROT) translate([0, 0, LEDGE_Z]) {
        color("#141414") cylinder(d = BOARD_D, h = BOARD_PCB);
        color("#d8d8d8") rotate(-90) translate([BOARD_D / 2 - 7, -4.5, -3.3]) cube([7.5, 9, 3.3]);   // USB-C
        color("#e8e8e8") rotate(-160) translate([BOARD_D / 2 - 6, -3, -6]) cube([6, 6, 6]);        // speaker plug
        color("#d0a030") rotate(-69) translate([BOARD_D / 2 - 12, -3, -5]) cube([12, 6, 5]);       // headphone jack
    }
}

BODY_COLOR = "#2b2d31";
TOP_COLOR  = [0.9, 0.93, 1.0, 0.6];

module assembled(gap = 0) {
    color(BODY_COLOR) base();
    pi_board();
    translate([0, 0, gap * 0.35]) speaker_part();
    translate([0, 0, gap]) color(BODY_COLOR) body();
    translate([0, 0, 2 * gap]) mic_board();
    translate([0, 0, H_BODY + 3 * gap]) color(TOP_COLOR) top();
}

if (part == "base") base();
else if (part == "body") body();
else if (part == "top") translate([0, 0, TOP_H]) rotate([180, 0, 0]) top();
else if (part == "top_up") top();
else if (part == "pi") pi_board();
else if (part == "speaker") speaker_part();
else if (part == "mic") mic_board();
else if (part == "all") assembled(0);
else if (part == "exploded") assembled(46);
