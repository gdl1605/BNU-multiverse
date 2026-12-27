// High-detail converter & real-world architectural enhancer for BNU Haidian Campus (Midnight).
// Aligns building roofs, facades, skylights, signage and courtyard landmarks with 4K satellite
// orthoimagery and BNU campus architectural references while preserving the 861 mesh slots.
//
// Vertex color alpha (0..255) surface tags consumed by BNUExterior.shader & Campus.PrepareFacade:
//   0..55   : architectural matte/semi-gloss (smoothness = a / 55)
//   80      : glossy / metallic architectural trim & bronze signage
//   96      : transmissive window glass (4-vert planar quads auto-upgrade to lit evening rooms)
//   112     : dormitory windows (warmer evening occupancy lighting)
//   140     : stone.jpg world-space paving
//   175     : turf.jpg world-space lawn
//   208     : gravel.jpg world-space road/gravel/tilled soil
//   240     : botanical foliage (soft wrap lighting)
//   252     : warm emissive night lamps, backlit plaques & kiosk counter glow
import fs from 'fs';
import path from 'path';
import { pathToFileURL } from 'url';

const args = process.argv.slice(2);
const campusDir = args[0] || 'D:/BNU校园共建/BNU-midnight-git/campus/v2';
const outFile = args[1] || 'D:/BNU游戏/Assets/StreamingAssets/BNUCampus/campus.bnu';
const meshoptPath = args[2] || 'D:/BNU校园共建/BNU-midnight-git/node_modules/meshoptimizer/meshopt_decoder.mjs';
const overrideDir = args[3] || '';

function packRGBA(r, g, b, tag) {
  return ((r & 255) | ((g & 255) << 8) | ((b & 255) << 16) | ((tag & 255) << 24)) >>> 0;
}

// Clean procedural 3D architectural geometry builder in Unity world coords (X east, Y up, Z north).
class ArchBuilder {
  constructor() {
    this.vx = [];
    this.inds = [];
  }
  addVert(x, y, z, nx, ny, nz, rgba) {
    const idx = this.vx.length;
    this.vx.push([x, y, z, nx, ny, nz, rgba]);
    return idx;
  }
  // Emit quad (p0 -> p1 -> p2 -> p3) with clockwise winding when viewed from outside (Unity LH).
  // Automatically computes outward unit normal from (p1 - p0) x (p2 - p0) in Unity left-handed space.
  addQuad(p0, p1, p2, p3, rgba) {
    const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2];
    const vx = p2[0] - p0[0], vy = p2[1] - p0[1], vz = p2[2] - p0[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;
    const i0 = this.addVert(p0[0], p0[1], p0[2], nx, ny, nz, rgba);
    const i1 = this.addVert(p1[0], p1[1], p1[2], nx, ny, nz, rgba);
    const i2 = this.addVert(p2[0], p2[1], p2[2], nx, ny, nz, rgba);
    const i3 = this.addVert(p3[0], p3[1], p3[2], nx, ny, nz, rgba);
    this.inds.push(i0, i1, i2, i0, i2, i3);
  }
  addTri(p0, p1, p2, rgba) {
    const ux = p1[0] - p0[0], uy = p1[1] - p0[1], uz = p1[2] - p0[2];
    const vx = p2[0] - p0[0], vy = p2[1] - p0[1], vz = p2[2] - p0[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len; ny /= len; nz /= len;
    const i0 = this.addVert(p0[0], p0[1], p0[2], nx, ny, nz, rgba);
    const i1 = this.addVert(p1[0], p1[1], p1[2], nx, ny, nz, rgba);
    const i2 = this.addVert(p2[0], p2[1], p2[2], nx, ny, nz, rgba);
    this.inds.push(i0, i1, i2);
  }
  addBox(x0, y0, z0, x1, y1, z1, rgba, topRgba = rgba, skipBottom = false) {
    // Top (+Y)
    this.addQuad([x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], topRgba);
    // Bottom (-Y)
    if (!skipBottom) {
      this.addQuad([x0, y0, z1], [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], rgba);
    }
    // South (-Z)
    this.addQuad([x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [x1, y0, z0], rgba);
    // North (+Z)
    this.addQuad([x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [x0, y0, z1], rgba);
    // West (-X)
    this.addQuad([x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [x0, y0, z0], rgba);
    // East (+X)
    this.addQuad([x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1], rgba);
  }
  addRotatedBoxY(cx, y0, y1, cz, hw, hd, angleRad, rgba, topRgba = rgba) {
    const c = Math.cos(angleRad), s = Math.sin(angleRad);
    const pt = (lx, y, lz) => [cx + lx * c - lz * s, y, cz + lx * s + lz * c];
    const b0 = pt(-hw, y0, -hd), b1 = pt(-hw, y0, hd), b2 = pt(hw, y0, hd), b3 = pt(hw, y0, -hd);
    const t0 = pt(-hw, y1, -hd), t1 = pt(-hw, y1, hd), t2 = pt(hw, y1, hd), t3 = pt(hw, y1, -hd);
    this.addQuad(t0, t1, t2, t3, topRgba);
    this.addQuad(b0, t0, t3, b3, rgba);
    this.addQuad(b2, t2, t1, b1, rgba);
    this.addQuad(b1, t1, t0, b0, rgba);
    this.addQuad(b3, t3, t2, b2, rgba);
  }
  // Overhanging traditional/residential hipped pitched roof with cornice fascia, ridge beam & optional dormers.
  addHippedRoof(x0, x1, z0, z1, yBase, rise, overhang, tileRgba, ridgeRgba, fasciaRgba, dormerCount = 0, winTag = 112) {
    const ax0 = x0 - overhang, ax1 = x1 + overhang;
    const az0 = z0 - overhang, az1 = z1 + overhang;
    const fasciaH = 0.42;
    // Crisp overhanging eave cornice slab
    this.addBox(ax0, yBase - fasciaH, az0, ax1, yBase, az1, fasciaRgba, fasciaRgba);
    const w = ax1 - ax0, d = az1 - az0;
    const yTop = yBase + rise;
    if (w >= d) {
      const inset = Math.min(d * 0.46, w * 0.32);
      const rx0 = ax0 + inset, rx1 = ax1 - inset;
      const cz = 0.5 * (az0 + az1);
      // South slope (-Z)
      this.addQuad([ax0, yBase, az0], [rx0, yTop, cz], [rx1, yTop, cz], [ax1, yBase, az0], tileRgba);
      // North slope (+Z)
      this.addQuad([ax1, yBase, az1], [rx1, yTop, cz], [rx0, yTop, cz], [ax0, yBase, az1], tileRgba);
      // West hip (-X)
      this.addTri([ax0, yBase, az1], [rx0, yTop, cz], [ax0, yBase, az0], tileRgba);
      // East hip (+X)
      this.addTri([ax1, yBase, az0], [rx1, yTop, cz], [ax1, yBase, az1], tileRgba);
      // Raised ornamental ridge crest beam
      if (rx1 - rx0 > 0.5) {
        this.addBox(rx0 - 0.15, yTop - 0.12, cz - 0.24, rx1 + 0.15, yTop + 0.22, cz + 0.24, ridgeRgba, ridgeRgba, true);
      }
      // Optional residential pitched dormers (老虎窗) on both South & North slopes (matches 丽泽/励耘 satellite!)
      if (dormerCount > 0 && rx1 - rx0 > 12) {
        const span = rx1 - rx0;
        const winRgba = packRGBA(48, 62, 72, winTag);
        for (let k = 0; k < dormerCount; k++) {
          const dcx = rx0 + span * ((k + 0.5) / dormerCount);
          const dhw = Math.min(1.65, (span / dormerCount) * 0.26);
          const dy0 = yBase + rise * 0.22;
          const dy1 = yBase + rise * 0.68;
          const dyPeak = dy1 + 0.72;
          // South dormer
          const szFace = az0 + (cz - az0) * 0.26;
          const szBack = az0 + (cz - az0) * 0.74;
          this.addBox(dcx - dhw, dy0, szFace, dcx + dhw, dy1, szBack, fasciaRgba, tileRgba, true);
          this.addQuad([dcx - dhw - 0.18, dy1, szFace - 0.15], [dcx, dyPeak, szFace - 0.15], [dcx, dyPeak, szBack], [dcx - dhw - 0.18, dy1, szBack], tileRgba);
          this.addQuad([dcx, dyPeak, szFace - 0.15], [dcx + dhw + 0.18, dy1, szFace - 0.15], [dcx + dhw + 0.18, dy1, szBack], [dcx, dyPeak, szBack], tileRgba);
          this.addTri([dcx - dhw, dy1, szFace], [dcx, dyPeak, szFace], [dcx + dhw, dy1, szFace], fasciaRgba);
          this.addQuad([dcx - dhw * 0.58, dy0 + 0.22, szFace - 0.03], [dcx - dhw * 0.58, dy1 - 0.18, szFace - 0.03], [dcx + dhw * 0.58, dy1 - 0.18, szFace - 0.03], [dcx + dhw * 0.58, dy0 + 0.22, szFace - 0.03], winRgba);
          // North dormer
          const nzFace = az1 - (az1 - cz) * 0.26;
          const nzBack = az1 - (az1 - cz) * 0.74;
          this.addBox(dcx - dhw, dy0, nzBack, dcx + dhw, dy1, nzFace, fasciaRgba, tileRgba, true);
          this.addQuad([dcx + dhw + 0.18, dy1, nzFace + 0.15], [dcx, dyPeak, nzFace + 0.15], [dcx, dyPeak, nzBack], [dcx + dhw + 0.18, dy1, nzBack], tileRgba);
          this.addQuad([dcx, dyPeak, nzFace + 0.15], [dcx - dhw - 0.18, dy1, nzFace + 0.15], [dcx - dhw - 0.18, dy1, nzBack], [dcx, dyPeak, nzBack], tileRgba);
          this.addTri([dcx + dhw, dy1, nzFace], [dcx, dyPeak, nzFace], [dcx - dhw, dy1, nzFace], fasciaRgba);
          this.addQuad([dcx + dhw * 0.58, dy0 + 0.22, nzFace + 0.03], [dcx + dhw * 0.58, dy1 - 0.18, nzFace + 0.03], [dcx - dhw * 0.58, dy1 - 0.18, nzFace + 0.03], [dcx - dhw * 0.58, dy0 + 0.22, nzFace + 0.03], winRgba);
        }
      }
    } else {
      const inset = Math.min(w * 0.46, d * 0.32);
      const rz0 = az0 + inset, rz1 = az1 - inset;
      const cx = 0.5 * (ax0 + ax1);
      // West slope (-X)
      this.addQuad([ax0, yBase, az1], [cx, yTop, rz1], [cx, yTop, rz0], [ax0, yBase, az0], tileRgba);
      // East slope (+X)
      this.addQuad([ax1, yBase, az0], [cx, yTop, rz0], [cx, yTop, rz1], [ax1, yBase, az1], tileRgba);
      // South hip (-Z)
      this.addTri([ax0, yBase, az0], [cx, yTop, rz0], [ax1, yBase, az0], tileRgba);
      // North hip (+Z)
      this.addTri([ax1, yBase, az1], [cx, yTop, rz1], [ax0, yBase, az1], tileRgba);
      if (rz1 - rz0 > 0.5) {
        this.addBox(cx - 0.24, yTop - 0.12, rz0 - 0.15, cx + 0.24, yTop + 0.22, rz1 + 0.15, ridgeRgba, ridgeRgba, true);
      }
    }
  }
  // Emit a 4-vertex planar rectangular window quad recognized by Campus.PrepareFacade for night occupancy lights!
  addFacadeWindowZ(x0, x1, y0, y1, z, faceNorth, tag = 96) {
    const rgba = packRGBA(46, 62, 74, tag);
    if (faceNorth) {
      this.addQuad([x1, y0, z], [x1, y1, z], [x0, y1, z], [x0, y0, z], rgba);
    } else {
      this.addQuad([x0, y0, z], [x0, y1, z], [x1, y1, z], [x1, y0, z], rgba);
    }
  }
  addFacadeWindowX(z0, z1, y0, y1, x, faceEast, tag = 96) {
    const rgba = packRGBA(46, 62, 74, tag);
    if (faceEast) {
      this.addQuad([x, y0, z0], [x, y1, z0], [x, y1, z1], [x, y0, z1], rgba);
    } else {
      this.addQuad([x, y0, z1], [x, y1, z1], [x, y1, z0], [x, y0, z0], rgba);
    }
  }
  addWindowRowZ(x0, x1, y0, y1, z, faceNorth, cols, pad = 0.42, tag = 96) {
    const step = (x1 - x0) / cols;
    for (let i = 0; i < cols; i++) {
      const wx0 = x0 + i * step + pad, wx1 = x0 + (i + 1) * step - pad;
      if (wx1 - wx0 > 0.3) this.addFacadeWindowZ(wx0, wx1, y0, y1, z, faceNorth, tag);
    }
  }
  addWindowRowX(z0, z1, y0, y1, x, faceEast, cols, pad = 0.42, tag = 96) {
    const step = (z1 - z0) / cols;
    for (let i = 0; i < cols; i++) {
      const wz0 = z0 + i * step + pad, wz1 = z0 + (i + 1) * step - pad;
      if (wz1 - wz0 > 0.3) this.addFacadeWindowX(wz0, wz1, y0, y1, x, faceEast, tag);
    }
  }
  // Double-pitched East-West gable roof (ridge along X) with triangular brick gable walls at X=x0 & X=x1!
  addGableRoofEW(x0, x1, z0, z1, yBase, rise, overhang, roofRgba, ridgeRgba, fasciaRgba, gableWallRgba) {
    const cz = 0.5 * (z0 + z1);
    const yTop = yBase + rise;
    const ax0 = x0 - overhang, ax1 = x1 + overhang;
    const az0 = z0 - overhang, az1 = z1 + overhang;
    // Triangular solid gable walls at West (-X) & East (+X)
    this.addTri([x0, yBase, z1], [x0, yTop, cz], [x0, yBase, z0], gableWallRgba);
    this.addTri([x1, yBase, z0], [x1, yTop, cz], [x1, yBase, z1], gableWallRgba);
    // Overhanging South & North roof slopes
    this.addQuad([ax0, yBase - 0.18, az0], [ax0, yTop, cz], [ax1, yTop, cz], [ax1, yBase - 0.18, az0], roofRgba);
    this.addQuad([ax1, yBase - 0.18, az1], [ax1, yTop, cz], [ax0, yTop, cz], [ax0, yBase - 0.18, az1], roofRgba);
    // White raking gable bargeboards & horizontal eave fascia
    this.addBox(ax0, yBase - 0.42, az0, ax1, yBase - 0.16, az0 + 0.32, fasciaRgba, fasciaRgba);
    this.addBox(ax0, yBase - 0.42, az1 - 0.32, ax1, yBase - 0.16, az1, fasciaRgba, fasciaRgba);
    this.addQuad([ax0, yBase - 0.36, az1], [ax0, yTop + 0.14, cz], [ax0, yTop - 0.14, cz], [ax0, yBase - 0.58, az1], fasciaRgba);
    this.addQuad([ax0, yTop + 0.14, cz], [ax0, yBase - 0.36, az0], [ax0, yBase - 0.58, az0], [ax0, yTop - 0.14, cz], fasciaRgba);
    this.addQuad([ax1, yBase - 0.36, az0], [ax1, yTop + 0.14, cz], [ax1, yTop - 0.14, cz], [ax1, yBase - 0.58, az0], fasciaRgba);
    this.addQuad([ax1, yTop + 0.14, cz], [ax1, yBase - 0.36, az1], [ax1, yBase - 0.58, az1], [ax1, yTop - 0.14, cz], fasciaRgba);
    this.addBox(ax0 - 0.08, yTop - 0.10, cz - 0.24, ax1 + 0.08, yTop + 0.20, cz + 0.24, ridgeRgba, ridgeRgba, true);
  }
  // Sculpted 5x5 Chinese calligraphy character relief (proud 3D strokes on Z or X plane!)
  addCharReliefZ(cx, cy, z, faceNorth, size, rgba, pattern) {
    const step = size / 5;
    const z0 = faceNorth ? z : z - 0.08, z1 = faceNorth ? z + 0.08 : z;
    for (let r = 0; r < 5; r++) {
      const row = pattern[r];
      for (let c = 0; c < 5; c++) {
        if (row[c] !== '#') continue;
        const x0 = cx - size * 0.5 + (faceNorth ? (4 - c) : c) * step;
        const y0 = cy + size * 0.5 - (r + 1) * step;
        this.addBox(x0, y0, z0, x0 + step * 0.94, y0 + step * 0.94, z1, rgba, rgba);
      }
    }
  }
  addCharReliefX(cz, cy, x, faceEast, size, rgba, pattern) {
    const step = size / 5;
    const x0 = faceEast ? x : x - 0.08, x1 = faceEast ? x + 0.08 : x;
    for (let r = 0; r < 5; r++) {
      const row = pattern[r];
      for (let c = 0; c < 5; c++) {
        if (row[c] !== '#') continue;
        const z0 = cz - size * 0.5 + (faceEast ? c : (4 - c)) * step;
        const y0 = cy + size * 0.5 - (r + 1) * step;
        this.addBox(x0, y0, z0, x1, y0 + step * 0.94, z0 + step * 0.94, rgba, rgba);
      }
    }
  }
  // Smooth semicircular round-arch floor-to-ceiling window/door bay along Z (for 学三食堂 & 教工之家, 019.jpeg)
  addRoundArchBayZ(cx, z, faceNorth, halfW, rectH, archR, wallRgba, frameRgba, glassRgba) {
    const d = faceNorth ? 0.05 : -0.05;
    const d2 = faceNorth ? 0.09 : -0.09;
    // Lower rectangular glass & dark mullions
    this.addFacadeWindowZ(cx - halfW + 0.14, cx + halfW - 0.14, 0.25, rectH, z + d, faceNorth, 96);
    this.addBox(cx - halfW, 0.18, Math.min(z, z + d2), cx - halfW + 0.16, rectH, Math.max(z, z + d2), frameRgba, frameRgba, true);
    this.addBox(cx + halfW - 0.16, 0.18, Math.min(z, z + d2), cx + halfW, rectH, Math.max(z, z + d2), frameRgba, frameRgba, true);
    this.addBox(cx - halfW, rectH - 0.14, Math.min(z, z + d2), cx + halfW, rectH + 0.04, Math.max(z, z + d2), frameRgba, frameRgba);
    // Semicircular fanlight arch + dark radial arch ring
    const segs = 12;
    for (let s = 0; s < segs; s++) {
      const a0 = (Math.PI * s) / segs, a1 = (Math.PI * (s + 1)) / segs;
      const x0 = cx + Math.cos(a0) * (archR - 0.14), y0 = rectH + Math.sin(a0) * (archR - 0.14);
      const x1 = cx + Math.cos(a1) * (archR - 0.14), y1 = rectH + Math.sin(a1) * (archR - 0.14);
      const ox0 = cx + Math.cos(a0) * archR, oy0 = rectH + Math.sin(a0) * archR;
      const ox1 = cx + Math.cos(a1) * archR, oy1 = rectH + Math.sin(a1) * archR;
      if (faceNorth) {
        this.addTri([cx, rectH, z + d], [x1, y1, z + d], [x0, y0, z + d], glassRgba);
        this.addQuad([x0, y0, z + d2], [x1, y1, z + d2], [ox1, oy1, z + d2], [ox0, oy0, z + d2], frameRgba);
      } else {
        this.addTri([cx, rectH, z + d], [x0, y0, z + d], [x1, y1, z + d], glassRgba);
        this.addQuad([x1, y1, z + d2], [x0, y0, z + d2], [ox0, oy0, z + d2], [ox1, oy1, z + d2], frameRgba);
      }
    }
  }
  // Chinese garden screen wall with a smooth polygonal circular Moon Gate (圆形月洞门) along Z = cz.
  addMoonGateScreenZ(cx, cz, halfSpan, thickness, wallH, gateRadius, wallRgba, trimRgba, copingRgba) {
    const z0 = cz - thickness * 0.5, z1 = cz + thickness * 0.5;
    const xL = cx - halfSpan, xR = cx + halfSpan;
    const archCenterY = gateRadius * 0.92;
    const openHalf = gateRadius; // clear walkway width = 2 * gateRadius
    // Left & right solid wing walls
    if (cx - openHalf - xL > 0.4) {
      this.addBox(xL, 0, z0, cx - openHalf, wallH, z1, wallRgba, copingRgba, true);
      this.addBox(xL - 0.08, wallH, z0 - 0.10, cx - openHalf, wallH + 0.22, z1 + 0.10, copingRgba, copingRgba);
    }
    if (xR - (cx + openHalf) > 0.4) {
      this.addBox(cx + openHalf, 0, z0, xR, wallH, z1, wallRgba, copingRgba, true);
      this.addBox(cx + openHalf, wallH, z0 - 0.10, xR + 0.08, wallH + 0.22, z1 + 0.10, copingRgba, copingRgba);
    }
    // Arch spandrel & circular moulded ring around the moon gate (from theta = -0.30*pi to +1.30*pi over top)
    const segs = 20;
    const topWallY = wallH + 0.36;
    this.addBox(cx - openHalf - 0.2, wallH + 0.22, z0 - 0.12, cx + openHalf + 0.2, topWallY + 0.18, z1 + 0.12, copingRgba, copingRgba);
    for (let s = 0; s < segs; s++) {
      // Top semicircle + side cheeks above y = 0.25m, keeping central ground passage 100% open!
      const a0 = -0.16 * Math.PI + (1.32 * Math.PI * s) / segs;
      const a1 = -0.16 * Math.PI + (1.32 * Math.PI * (s + 1)) / segs;
      const ix0 = cx + Math.cos(a0) * gateRadius, iy0 = Math.max(0, archCenterY + Math.sin(a0) * gateRadius);
      const ix1 = cx + Math.cos(a1) * gateRadius, iy1 = Math.max(0, archCenterY + Math.sin(a1) * gateRadius);
      const ox0 = cx + Math.cos(a0) * (gateRadius + 0.22), oy0 = Math.max(0, archCenterY + Math.sin(a0) * (gateRadius + 0.22));
      const ox1 = cx + Math.cos(a1) * (gateRadius + 0.22), oy1 = Math.max(0, archCenterY + Math.sin(a1) * (gateRadius + 0.22));
      // Moulded white circular ring (proud by 3cm)
      this.addQuad([ix1, iy1, z0 - 0.03], [ox1, oy1, z0 - 0.03], [ox0, oy0, z0 - 0.03], [ix0, iy0, z0 - 0.03], trimRgba);
      this.addQuad([ix0, iy0, z1 + 0.03], [ox0, oy0, z1 + 0.03], [ox1, oy1, z1 + 0.03], [ix1, iy1, z1 + 0.03], trimRgba);
      // Inner arch soffit
      this.addQuad([ix0, iy0, z0 - 0.03], [ix0, iy0, z1 + 0.03], [ix1, iy1, z1 + 0.03], [ix1, iy1, z0 - 0.03], trimRgba);
      // Spandrel infill between outer ring and top coping / side jambs
      const bx0 = Math.cos(a0) >= 0 ? cx + openHalf : cx - openHalf;
      const bx1 = Math.cos(a1) >= 0 ? cx + openHalf : cx - openHalf;
      if (Math.sin(a0) >= 0.25 && Math.sin(a1) >= 0.25) {
        this.addQuad([ox1, oy1, z0], [ox1, topWallY, z0], [ox0, topWallY, z0], [ox0, oy0, z0], wallRgba);
        this.addQuad([ox0, oy0, z1], [ox0, topWallY, z1], [ox1, topWallY, z1], [ox1, oy1, z1], wallRgba);
      } else if (bx0 === bx1) {
        this.addQuad([ox1, oy1, z0], [bx1, oy1, z0], [bx0, oy0, z0], [ox0, oy0, z0], wallRgba);
        this.addQuad([ox0, oy0, z1], [bx0, oy0, z1], [bx1, oy1, z1], [ox1, oy1, z1], wallRgba);
      }
    }
  }
  toPart() {
    if (this.vx.length === 0 || this.inds.length === 0) return null;
    const vBuf = Buffer.allocUnsafe(this.vx.length * 28);
    for (let i = 0; i < this.vx.length; i++) {
      const v = this.vx[i], o = i * 28;
      vBuf.writeFloatLE(v[0], o);
      vBuf.writeFloatLE(v[1], o + 4);
      vBuf.writeFloatLE(v[2], o + 8);
      vBuf.writeFloatLE(v[3], o + 12);
      vBuf.writeFloatLE(v[4], o + 16);
      vBuf.writeFloatLE(v[5], o + 20);
      vBuf.writeUInt32LE(v[6], o + 24);
    }
    const iBuf = Buffer.allocUnsafe(this.inds.length * 4);
    for (let i = 0; i < this.inds.length; i++) {
      iBuf.writeUInt32LE(this.inds[i], i * 4);
    }
    return [vBuf, iBuf];
  }
}

// Exclude deleted 家属区 (Residential Community) outside the main BNU school perimeter ("我们只做学校里面的").
function inRemovedFamilyZone(x, z) {
  if (x > -186.8 && z > 366.8) return true; // NE: 乐育2~9, 北区物美, 职工食堂, 实习餐厅, 三食堂, 校医院, 二公寓, 实验小学, 丽泽1~14, 社区东一/二门
  if (x > -318.0 && z > 541.6) return true; // N-Central: 实验幼儿园, 励耘红楼1~8, 京师路北端
  if (x > -466.5 && z > 666.6) return true; // N-MidWest: 锅炉房, 教工活动室, 维修院
  if (z > 748.6) return true;               // Far-North: 励耘1~6楼, 励耘超市, 社区北一/二门
  if (x < -667.5 && z > 543.8 && !(x <= -702.4 && z <= 547.2)) return true; // Far-NW: 励耘7~13楼 (preserves 西门!)
  return false;
}

const SW_GREY_TILE_DORM_NODES = new Set([
  '学10楼', '学11楼', '学12楼', '学13楼', '学14楼', '学15楼',
  '宿舍楼梯间00', '宿舍楼梯间01', '宿舍楼梯间02', '宿舍楼梯间03',
  '学8楼', '学8楼 • 端部', '学8楼 • 端部.001',
  '学9楼', '学9楼 • 端部', '学9楼 • 端部.001',
  '学18楼', '学17楼', '学6楼', '学7楼',
  '学5楼 • 长廊', '学5楼 • 翼部', '学5楼 • 翼部.001'
]);

const SW_ADD_GREY_PITCHED_ROOF = new Set(['学10楼', '学11楼', '学15楼']);

const WEST_HIGHRISE_TOWER_NODES = new Set([
  '学1楼', '学1楼 • 西段', '学1楼 • 东段',
  '学2楼', '学2楼 • 西段', '学2楼 • 东段',
  '学3楼', '学3楼 • 西段', '学3楼 • 东段',
  '学4楼', '学4楼 • 西段', '学4楼 • 东段',
  '学16楼 • 南楼', '学16楼 • 翼 0', '学16楼 • 翼 1',
  '田家炳艺术楼', '田家炳艺术楼 • 东塔'
]);

const HERITAGE_TEACHING_ADD_ROOF = new Set(['教八楼', '教四楼', '教九楼', '教三楼']);

// Inside-campus dining halls & supermarkets rebuilt 1:1 from 2024-2026 photos, official BNU map & satellite!
const REPLACED_DINING_NODES = new Set([
  '新乐群食堂', '锅炉房南站', '学五学八食堂', '学子超市', '澡堂', '留学生食堂'
]);

function buildCampusFenceSegment(b, x0, z0, x1, z1) {
  const stonePlinth = packRGBA(166, 164, 158, 16);
  const brickPier = packRGBA(158, 74, 62, 18);
  const pierCap = packRGBA(226, 222, 212, 20);
  const ironRail = packRGBA(44, 48, 52, 28);
  const dx = x1 - x0, dz = z1 - z0;
  const len = Math.hypot(dx, dz);
  if (len < 0.5) return;
  const alongX = Math.abs(dx) >= Math.abs(dz);
  const hw = 0.22;
  if (alongX) {
    const xa = Math.min(x0, x1), xb = Math.max(x0, x1);
    b.addBox(xa, 0, z0 - hw, xb, 0.58, z0 + hw, stonePlinth, pierCap, true);
    b.addBox(xa, 2.16, z0 - 0.06, xb, 2.26, z0 + 0.06, ironRail, ironRail);
    b.addBox(xa, 0.72, z0 - 0.06, xb, 0.80, z0 + 0.06, ironRail, ironRail);
    const bays = Math.max(1, Math.round((xb - xa) / 4.4));
    const step = (xb - xa) / bays;
    for (let i = 0; i <= bays; i++) {
      const px = xa + i * step;
      b.addBox(px - 0.28, 0, z0 - 0.30, px + 0.28, 2.34, z0 + 0.30, brickPier, pierCap, true);
      b.addBox(px - 0.34, 2.34, z0 - 0.36, px + 0.34, 2.46, z0 + 0.36, pierCap, pierCap);
      if (i < bays) {
        for (let bx = px + 0.65; bx < px + step - 0.45; bx += 0.55) {
          b.addBox(bx - 0.035, 0.58, z0 - 0.04, bx + 0.035, 2.24, z0 + 0.04, ironRail, ironRail, true);
        }
      }
    }
  } else {
    const za = Math.min(z0, z1), zb = Math.max(z0, z1);
    b.addBox(x0 - hw, 0, za, x0 + hw, 0.58, zb, stonePlinth, pierCap, true);
    b.addBox(x0 - 0.06, 2.16, za, x0 + 0.06, 2.26, zb, ironRail, ironRail);
    b.addBox(x0 - 0.06, 0.72, za, x0 + 0.06, 0.80, zb, ironRail, ironRail);
    const bays = Math.max(1, Math.round((zb - za) / 4.4));
    const step = (zb - za) / bays;
    for (let i = 0; i <= bays; i++) {
      const pz = za + i * step;
      b.addBox(x0 - 0.30, 0, pz - 0.28, x0 + 0.30, 2.34, pz + 0.28, brickPier, pierCap, true);
      b.addBox(x0 - 0.36, 2.34, pz - 0.34, x0 + 0.36, 2.46, pz + 0.34, pierCap, pierCap);
      if (i < bays) {
        for (let bz = pz + 0.65; bz < pz + step - 0.45; bz += 0.55) {
          b.addBox(x0 - 0.04, 0.58, bz - 0.035, x0 + 0.04, 2.24, bz + 0.035, ironRail, ironRail, true);
        }
      }
    }
  }
}

function buildReplacedDiningNode(nodeName) {
  const b = new ArchBuilder();
  const plinth = packRGBA(118, 122, 126, 16);
  const whiteTrim = packRGBA(236, 234, 226, 20);
  const pureWhite = packRGBA(242, 244, 246, 22);
  const lightDeck = packRGBA(186, 190, 194, 20);
  const silverDeck = packRGBA(212, 218, 224, 26);
  const sageRoof = packRGBA(108, 126, 118, 18);
  const darkFrame = packRGBA(44, 48, 54, 28);
  const warmGlow = packRGBA(250, 214, 146, 252);

  // 5x5 stroke bitmaps for BNU cafeteria signage reliefs
  const GLYPHS = {
    xin:  ['##.##', '#####', '##.#.', '.###.', '#.#.#'],
    le:   ['#.###', '#####', '..#..', '#####', '.#.#.'],
    qun:  ['#####', '..#.#', '#####', '#.#.#', '#####'],
    shi:  ['..#..', '.###.', '#####', '.###.', '.#.##'],
    tang: ['..#..', '#####', '.###.', '..#..', '#####'],
    xue:  ['.#.#.', '#####', '..#..', '#####', '..#..'],
    wu:   ['#####', '..#..', '.###.', '..#.#', '#####'],
    liu:  ['###.#', '#.#.#', '#####', '.###.', '.#.#.'],
    sheng:['..#..', '#####', '.###.', '..#..', '#####'],
    di:   ['#.#.#', '#####', '.###.', '..#.#', '###..'],
    liu6: ['..#..', '#####', '..#..', '.#.#.', '#...#'],
    xi:   ['#####', '..#..', '#####', '#.#.#', '#####'],
    bei:  ['.#.#.', '##.##', '.#.#.', '.#.##', '##..#'],
    feng: ['#####', '#.#.#', '#.###', '#..#.', '#...#'],
    wei:  ['#####', '#.#.#', '#####', '..#..', '.#.#.'],
    can:  ['##.##', '#####', '.###.', '.###.', '#..##'],
    ting: ['..#..', '#####', '#....', '#.###', '#..#.']
  };

  // 1. 新乐群食堂 (2026-09 renovated North facade bnu_2026_xinlequn_full.png + official BNU map + bnu_true_sat_sw_dining.jpg):
  //    True South-side East-West 3-4 story terracotta-red building (X in [-651.2, -589.2], Z in [-12.0, 20.8]),
  //    preserving the large tree-lined North Lawn & Plaza (Z in [22, 72])!
  if (nodeName === '新乐群食堂') {
    const redWall = packRGBA(174, 80, 64, 16);
    const signRed = packRGBA(218, 34, 28, 30);
    const goldSign = packRGBA(242, 198, 72, 80);
    const trussSilver = packRGBA(236, 240, 244, 80);
    const canopyGlass = packRGBA(148, 196, 220, 96);
    const skyBlueTrim = packRGBA(48, 146, 214, 30);
    const brownPier = packRGBA(136, 110, 98, 22);

    // Main E-W 3-story terracotta mass (X in [-651.2, -589.2], Z in [-12.0, 20.8])
    b.addBox(-651.2, 0, -12.0, -589.2, 1.02, 20.8, plinth, plinth, true);
    b.addBox(-651.2, 1.02, -12.0, -589.2, 10.85, 20.8, redWall, lightDeck, true);
    // Projecting NW & NE 4-story terracotta wings framing the recessed North glass hall (bnu_2026_xinlequn_full.png!)
    b.addBox(-651.2, 0, -12.0, -632.8, 14.55, 22.4, redWall, lightDeck, true);
    b.addBox(-607.6, 0, -12.0, -589.2, 14.55, 22.4, redWall, lightDeck, true);
    // Recessed 4F central terracotta clerestory + white rooftop safety handrail
    b.addBox(-632.8, 10.85, -8.5, -607.6, 13.80, 20.8, redWall, lightDeck, true);
    b.addBox(-632.4, 13.80, 20.55, -608.0, 14.32, 20.72, pureWhite, pureWhite);
    // Central rooftop grey-silver mechanical equipment spine matching bnu_true_sat_sw_dining.jpg
    b.addBox(-644.0, 13.80, -6.5, -596.5, 15.25, 8.5, lightDeck, silverDeck, true);
    // Continuous horizontal silver-white pipe/cornice beam across Y = 10.55..10.88m (bnu_2026_xinlequn_full.png!)
    b.addBox(-651.4, 10.55, -12.15, -589.0, 10.88, 22.58, trussSilver, trussSilver);

    // 4F white-mullioned grid windows on NE wing (3 windows), NW wing (2 windows), and center recess (4 windows)
    b.addWindowRowZ(-606.2, -590.6, 11.45, 13.55, 22.44, true, 3, 0.72, 96);
    b.addWindowRowZ(-649.8, -634.2, 11.45, 13.55, 22.44, true, 2, 1.15, 96);
    b.addWindowRowZ(-631.2, -609.2, 11.35, 13.35, 20.84, true, 4, 0.75, 96);

    // Recessed 2-story dark-framed glass curtain wall (X in [-632.6, -607.8], Y in [1.05, 8.02], Z = 20.84)
    b.addBox(-632.8, 1.02, 20.62, -607.6, 8.08, 20.84, darkFrame, darkFrame, true);
    for (const [fy0, fy1] of [[1.22, 4.35], [4.62, 7.82]]) {
      b.addWindowRowZ(-632.2, -624.8, fy0, fy1, 20.88, true, 3, 0.16, 96);
      b.addWindowRowZ(-623.9, -616.5, fy0, fy1, 20.88, true, 3, 0.16, 96);
      b.addWindowRowZ(-615.6, -608.2, fy0, fy1, 20.88, true, 3, 0.16, 96);
    }
    // Two brown-granite structural piers separating the 3 glass curtain bays
    b.addBox(-624.8, 1.02, 20.7, -623.9, 8.08, 21.02, brownPier, whiteTrim, true);
    b.addBox(-616.5, 1.02, 20.7, -615.6, 8.08, 21.02, brownPier, whiteTrim, true);

    // 3D Silver-White Triangular Space-Frame Glass Canopy + 4 angled tension tie-rods (bnu_2026_xinlequn_full.png!)
    b.addBox(-633.8, 8.05, 20.84, -606.6, 8.20, 25.35, trussSilver, canopyGlass);
    for (let tx = -633.4; tx <= -606.9; tx += 2.2) {
      b.addBox(tx - 0.07, 7.68, 20.84, tx + 0.07, 8.05, 25.30, trussSilver, trussSilver);
    }
    for (const tz of [21.6, 23.4, 25.2]) {
      b.addBox(-633.8, 7.68, tz - 0.07, -606.6, 7.84, tz + 0.07, trussSilver, trussSilver);
    }
    for (const rx of [-629.5, -623.5, -616.9, -610.9]) {
      b.addQuad([rx - 0.06, 10.55, 20.86], [rx + 0.06, 10.55, 20.86], [rx + 0.06, 8.18, 24.3], [rx - 0.06, 8.18, 24.3], darkFrame);
    }

    // Deepened Entrance Vestibule (避风阁) with silver round columns, sky-blue top rim & red LED welcome banner!
    b.addBox(-625.4, 1.02, 20.84, -615.0, 3.85, 23.85, darkFrame, silverDeck, true);
    b.addWindowRowZ(-624.8, -615.6, 1.12, 3.68, 23.89, true, 4, 0.18, 96);
    // Silver round columns at front corners of vestibule + beveled silver-white roof & sky-blue trim
    b.addBox(-625.35, 1.02, 23.55, -624.85, 3.88, 24.05, trussSilver, trussSilver, true);
    b.addBox(-615.55, 1.02, 23.55, -615.05, 3.88, 24.05, trussSilver, trussSilver, true);
    b.addBox(-625.8, 3.85, 20.84, -614.6, 4.38, 24.22, pureWhite, trussSilver);
    b.addBox(-625.85, 4.30, 20.84, -614.55, 4.46, 24.28, skyBlueTrim, skyBlueTrim);
    // Glowing red LED welcome bar inside doorway + crisp "新樂羣食堂" calligraphy relief on white fascia
    b.addBox(-621.8, 3.18, 23.90, -618.6, 3.62, 23.96, signRed, warmGlow);
    const xlqChars = [GLYPHS.xin, GLYPHS.le, GLYPHS.qun, GLYPHS.shi, GLYPHS.tang];
    for (let ci = 0; ci < 5; ci++) {
      const cx = -617.2 - ci * 1.50;
      b.addCharReliefZ(cx, 4.08, 24.23, true, 0.44, signRed, xlqChars[ci]);
    }

    // Full-width 6-step light-grey granite entrance staircase (bnu_2026_xinlequn_full.png!)
    for (let st = 0; st < 6; st++) {
      b.addBox(-631.6, 0, 23.85 + st * 0.62, -608.8, (6 - st) * 0.17, 24.50 + st * 0.62, packRGBA(198, 200, 198, 18), packRGBA(214, 216, 214, 18), true);
    }

    // South, East & West dining hall windows + East canopy & NE golden "新樂羣" emblem
    for (const [fy0, fy1] of [[1.4, 3.5], [4.6, 6.8], [7.8, 9.9]]) {
      b.addWindowRowZ(-649.0, -591.4, fy0, fy1, -12.04, false, 12, 0.55, 96);
      b.addWindowRowX(-10.2, 20.4, fy0, fy1, -651.24, false, 7, 0.55, 96);
      b.addWindowRowX(-10.2, 20.4, fy0, fy1, -589.16, true, 7, 0.55, 96);
    }
    b.addBox(-589.2, 3.85, 1.0, -587.8, 4.22, 9.5, trussSilver, canopyGlass);
    for (let gi = 0; gi < 3; gi++) {
      b.addCharReliefZ(-605.5 + gi * 1.4, 8.85, 22.44, true, 0.68, goldSign, xlqChars[gi]);
    }
    return b.toPart();
  }

  // 2. 锅炉房南站 -> 中水站 (NE edge of 新乐群 North Lawn, X in [-605.5, -589.5], Z in [30.5, 58.0])
  if (nodeName === '锅炉房南站') {
    const wall = packRGBA(204, 202, 196, 16);
    const redBand = packRGBA(168, 74, 60, 18);
    b.addBox(-605.5, 0, 30.5, -589.5, 6.2, 58.0, wall, lightDeck, true);
    b.addBox(-605.7, 5.95, 30.3, -589.3, 6.55, 58.2, redBand, silverDeck);
    b.addWindowRowX(32.5, 56.0, 2.0, 4.2, -589.46, true, 5, 0.5, 96);
    b.addWindowRowX(32.5, 56.0, 2.0, 4.2, -605.54, false, 5, 0.5, 96);
    return b.toPart();
  }

  // 3. 学五食堂 (North/Center 2/3) + 学生第八食堂/民族餐厅/西北风味餐厅 (South 1/3):
  //    ONE continuous connected North-South 2-story complex (X in [-579.4, -519.2], Z in [-12.6, 58.8])
  //    matching bnu_true_sat_sw_dining.jpg, official BNU map & Photos #2, #3, #4, #5, #6, #8 right!
  if (nodeName === '学五学八食堂') {
    const terracotta = packRGBA(168, 72, 58, 18);
    const charcoalFascia = packRGBA(52, 56, 60, 30);
    const darkFluted = packRGBA(38, 36, 36, 20);
    const perfSilver = packRGBA(224, 228, 232, 80);
    const signRed = packRGBA(224, 34, 28, 30);
    const signBlue = packRGBA(34, 88, 174, 26);
    const yamikeGreen = packRGBA(58, 134, 68, 22);
    const wumingRed = packRGBA(206, 42, 34, 26);
    const wumingYellow = packRGBA(244, 198, 44, 26);
    const awningTeal = packRGBA(88, 152, 168, 96);

    // Continuous 2-story base & sage-greenish-grey roof deck (bnu_true_sat_sw_dining.jpg!)
    b.addBox(-579.4, 0, -12.6, -519.2, 4.55, 58.8, darkFluted, sageRoof, true);
    b.addBox(-579.4, 4.55, 12.5, -519.2, 8.05, 58.8, pureWhite, sageRoof, true);
    // Terracotta-red 2F upper frieze + white horizontal stripe + white parapet coping on 学五食堂 (Photos #2, #3, #6!)
    b.addBox(-579.4, 8.05, 12.5, -519.2, 9.68, 58.8, terracotta, sageRoof, true);
    b.addBox(-579.52, 9.32, 12.4, -519.08, 9.50, 58.92, pureWhite, pureWhite);
    b.addBox(-579.56, 9.68, 12.38, -519.04, 10.32, 58.96, pureWhite, sageRoof);
    // South 1/3 (Z in [-12.6, 12.5]) = 学生第八食堂 (民族餐厅 / 西北风味餐厅) clean off-white/grey 2F mass
    b.addBox(-579.4, 4.55, -12.6, -519.2, 9.95, 12.5, packRGBA(228, 228, 224, 20), sageRoof, true);
    b.addBox(-579.52, 9.65, -12.72, -519.08, 10.15, 12.52, pureWhite, sageRoof);
    // Central-west bright silver-white skylight & HVAC deck matching bnu_true_sat_sw_dining.jpg!
    b.addBox(-572.5, 9.95, 12.0, -543.5, 11.15, 36.0, whiteTrim, silverDeck, true);
    for (const hz of [-4.0, 4.0, 42.0, 50.0]) {
      b.addBox(-575.0, 9.95, hz, -569.5, 10.85, hz + 3.4, silverDeck, silverDeck, true);
    }

    // Continuous 2F blue-tinted white-mullioned ribbon windows around North, West, East & South
    b.addWindowRowZ(-578.0, -520.6, 4.95, 7.92, 58.84, true, 16, 0.16, 96);
    b.addWindowRowX(13.5, 57.6, 4.95, 7.92, -579.44, false, 12, 0.16, 96);
    b.addWindowRowX(13.5, 57.6, 4.95, 7.92, -519.16, true, 12, 0.16, 96);
    b.addWindowRowZ(-577.5, -521.0, 5.05, 7.95, -12.64, false, 14, 0.22, 96);
    b.addWindowRowX(-11.2, 11.5, 5.05, 7.95, -579.44, false, 6, 0.22, 96);
    b.addWindowRowX(-11.2, 11.5, 5.05, 7.95, -519.16, true, 6, 0.22, 96);

    // Signature vertical silver-white perforated-metal pilasters rising slightly above parapet (Photos #6 & #8 right!)
    for (const pz of [16.5, 28.5, 40.5, 52.5]) {
      b.addBox(-519.2, 4.55, pz - 0.48, -518.72, 10.68, pz + 0.48, perfSilver, perfSilver, true);
      b.addBox(-579.88, 4.55, pz - 0.48, -579.4, 10.68, pz + 0.48, perfSilver, perfSilver, true);
    }
    for (const px of [-568.0, -553.0, -538.0, -524.5]) {
      b.addBox(px - 0.48, 4.55, 58.8, px + 0.48, 10.68, 59.26, perfSilver, perfSilver, true);
    }

    // --- A. West 1F Main Facade (Photo #2 bnu_2026_xue5_main.png: charcoal aluminum fascia + red "学 五 食 堂") ---
    b.addBox(-580.42, 0, 13.5, -579.4, 1.05, 55.2, darkFluted, darkFluted, true);
    b.addBox(-580.42, 1.05, 13.5, -579.4, 3.58, 55.2, darkFrame, charcoalFascia, true);
    b.addBox(-580.55, 3.58, 13.3, -579.4, 4.58, 55.4, charcoalFascia, silverDeck);
    b.addWindowRowX(14.5, 54.2, 1.12, 3.45, -580.45, false, 10, 0.20, 96);
    const x5Chars = [GLYPHS.xue, GLYPHS.wu, GLYPHS.shi, GLYPHS.tang];
    for (let ci = 0; ci < 4; ci++) {
      // Looking East (+X) at West facade: left-to-right is North-to-South (Z = 40.5 -> 30.0)
      b.addCharReliefX(40.2 - ci * 3.2, 4.08, -580.56, false, 0.78, signRed, x5Chars[ci]);
    }
    // Colorful 1F food-court window header banners (学五食堂欢迎您 / LUCKY HOT DOG / 肉蟹煲, Photo #2!)
    b.addBox(-580.48, 2.75, 36.5, -580.38, 3.48, 44.5, charcoalFascia, charcoalFascia);
    b.addBox(-580.48, 2.75, 30.2, -580.38, 3.48, 36.2, pureWhite, pureWhite);
    b.addBox(-580.48, 2.75, 24.5, -580.38, 3.48, 30.0, wumingRed, wumingRed);

    // --- B. North 1F Facade facing 立身路 & 学7楼 (Photo #3 bnu_2026_xue5_street.png: 五谷坊 + blue-green takeout awnings) ---
    b.addBox(-579.4, 0, 55.2, -573.0, 4.45, 59.85, darkFluted, silverDeck, true);
    b.addBox(-580.48, 3.25, 55.0, -573.0, 4.38, 59.95, packRGBA(172, 46, 48, 24), silverDeck); // 五谷坊 corner fascia
    b.addBox(-573.0, 0, 58.8, -522.0, 4.45, 59.80, charcoalFascia, silverDeck, true);
    b.addWindowRowZ(-572.2, -522.8, 1.08, 3.45, 59.84, true, 12, 0.22, 96);
    for (let ax = -570.5; ax <= -527.5; ax += 7.2) {
      b.addQuad([ax, 2.85, 59.84], [ax + 5.4, 2.85, 59.84], [ax + 5.4, 2.35, 60.48], [ax, 2.35, 60.48], awningTeal);
    }
    b.addBox(-534.5, 2.55, 59.82, -530.5, 3.42, 59.92, signBlue, signBlue); // 学五食堂二层入口

    // --- C. NE Corner & East 1F Facade facing 美食一条街 alley (Photos #6 & #8 right: 呀咪客水果超市 + 无名缘粉面 + 卤肉饭) ---
    b.addBox(-519.2, 0, 13.0, -518.55, 3.25, 58.8, darkFluted, silverDeck, true);
    b.addWindowRowX(14.0, 57.8, 1.02, 3.12, -518.51, true, 10, 0.24, 96);
    // NE corner green-and-white vertical-striped "呀咪客水果超市" fascia + blue corner guide sign (Photo #6!)
    b.addBox(-521.8, 3.25, 45.0, -518.42, 4.42, 59.15, yamikeGreen, silverDeck);
    for (let sz = 45.6; sz <= 58.2; sz += 0.95) {
      b.addBox(-518.44, 3.30, sz, -518.36, 4.36, sz + 0.35, pureWhite, pureWhite);
    }
    b.addBox(-518.46, 0.65, 58.35, -518.35, 3.22, 59.18, signBlue, signBlue); // blue 学子超市入口 corner board
    // Mid-alley red & yellow "无名缘粉面" + overhead backlit menu board (Photo #8 right!)
    b.addBox(-519.2, 3.25, 28.5, -518.42, 4.42, 45.0, wumingYellow, silverDeck);
    b.addBox(-518.45, 3.42, 31.0, -518.36, 4.26, 43.5, wumingRed, wumingRed);
    b.addBox(-518.46, 2.42, 30.5, -518.34, 3.12, 43.0, warmGlow, warmGlow);
    // South-mid alley "东北卤肉饭" storefront
    b.addBox(-519.2, 3.25, 13.0, -518.42, 4.42, 28.5, wumingRed, silverDeck);
    b.addBox(-518.45, 3.40, 19.5, -518.36, 4.20, 24.5, signBlue, signBlue);

    // --- D. South 1/3 Main Entrance = 学生第八食堂 (民族餐厅 / 西北风味餐厅, Photos #4 & #5 bnu_2026_xibei_halal.png!) ---
    const blackMarble = packRGBA(36, 40, 44, 34);
    const halalGreen = packRGBA(28, 92, 58, 22);
    const halalGold = packRGBA(238, 196, 82, 80);
    const copperDoor = packRGBA(156, 114, 78, 32);
    // SW exterior steel fire-escape stair (Photo #4 bnu_2026_xue8_street.png!)
    b.addBox(-577.6, 0, -14.1, -574.6, 9.8, -13.85, darkFrame, darkFrame, true);
    for (const ly of [3.2, 6.4, 9.2]) {
      b.addBox(-577.8, ly, -14.15, -574.4, ly + 0.22, -12.6, darkFrame, silverDeck);
    }
    // Projecting dark charcoal-black marble entrance canopy & flanking marble piers (X in [-557.8, -540.2])
    b.addBox(-557.8, 3.75, -14.95, -540.2, 5.25, -12.6, blackMarble, silverDeck);
    b.addBox(-557.4, 0.45, -13.55, -554.8, 3.75, -12.6, blackMarble, blackMarble, true);
    b.addBox(-543.2, 0.45, -13.55, -540.6, 3.75, -12.6, blackMarble, blackMarble, true);
    // 3 white round soffit downlights underneath canopy (Photo #5!)
    for (const lx of [-553.2, -549.0, -544.8]) {
      b.addBox(lx - 0.55, 3.66, -14.3, lx + 0.55, 3.75, -13.4, warmGlow, warmGlow);
    }
    // Silver-gold circular BNU seal on left + 6 golden calligraphy characters "西 北 風 味 餐 廳"
    b.addBox(-556.3, 4.10, -15.02, -555.1, 4.95, -14.94, pureWhite, pureWhite);
    const xbChars = [GLYPHS.xi, GLYPHS.bei, GLYPHS.feng, GLYPHS.wei, GLYPHS.can, GLYPHS.ting];
    for (let ci = 0; ci < 6; ci++) {
      b.addCharReliefZ(-553.4 + ci * 2.15, 4.52, -14.96, false, 0.82, halalGold, xbChars[ci]);
    }
    // Dark-green gold-bordered sub-signboard ("齐齐哈尔烤肉 · 北京铜锅涮肉 / 西北清真菜 · 川湘家常菜")
    b.addBox(-554.6, 2.78, -13.30, -543.4, 3.60, -13.12, halalGold, halalGold);
    b.addBox(-554.45, 2.86, -13.34, -543.55, 3.52, -13.24, halalGreen, halalGreen);
    b.addBox(-553.6, 3.24, -13.38, -544.4, 3.38, -13.32, pureWhite, pureWhite);
    b.addBox(-553.6, 2.98, -13.38, -544.4, 3.12, -13.32, pureWhite, pureWhite);
    // Warm copper-framed doorway + 3 wide granite entrance steps
    b.addBox(-554.6, 0.45, -13.15, -543.4, 2.78, -12.6, copperDoor, copperDoor, true);
    b.addWindowRowZ(-553.8, -544.2, 0.52, 2.68, -13.18, false, 4, 0.20, 96);
    for (let st = 0; st < 3; st++) {
      b.addBox(-558.0, 0, -15.35 + st * 0.45, -540.0, (st + 1) * 0.15, -12.6, lightDeck, silverDeck, true);
    }
    return b.toPart();
  }

  // 4. 物美学子超市 (STRICTLY 1-STORY ONLY per user & Photo #7 bnu_2026_wumei_xuezi.png & Photo #8 left!):
  //    X in [-514.0, -492.4], Z in [36.4, 60.6], Y = 0..4.85m (open sky above 1st floor, 5.2m 美食一条街 alley on West!)
  if (nodeName === '学子超市') {
    const creamBody = packRGBA(236, 234, 228, 18);
    const wumartAmber = packRGBA(224, 158, 38, 24);
    const wumartBlue = packRGBA(24, 92, 184, 26);
    const wumartRed = packRGBA(214, 36, 32, 26);
    const yogurtGreen = packRGBA(26, 76, 52, 24);
    const kuafuYellow = packRGBA(244, 202, 34, 24);
    const fruitGreen = packRGBA(106, 178, 78, 22);
    const darkAwning = packRGBA(28, 48, 38, 22);

    // 1-Story ONLY building mass (Y = 0..4.60m + parapet coping 4.60..4.88m)
    b.addBox(-514.0, 0, 36.4, -492.4, 4.60, 60.6, creamBody, lightDeck, true);
    b.addBox(-514.12, 4.58, 36.28, -492.28, 4.88, 60.72, pureWhite, silverDeck);
    // Small recessed utility courtyard patch on roof matching bnu_true_sat_sw_dining.jpg
    b.addBox(-507.5, 4.88, 44.5, -498.5, 5.15, 53.5, packRGBA(158, 164, 168, 18), silverDeck, true);

    // Wide Golden-Amber "物美 WUMART 北京师范大学学子超市" upper 1F fascia on North & West (Photo #7!)
    b.addBox(-514.28, 3.42, 43.8, -514.0, 4.58, 60.75, wumartAmber, pureWhite);
    b.addBox(-514.28, 3.42, 60.6, -492.4, 4.58, 60.92, wumartAmber, pureWhite);
    // Blue Wumart emblem + red "物美" + white "北京师范大学学子超市" relief bars
    b.addBox(-514.34, 3.72, 57.6, -514.24, 4.35, 59.6, wumartBlue, wumartBlue);
    b.addBox(-514.34, 3.95, 54.4, -514.24, 4.36, 57.2, wumartRed, wumartRed);
    b.addBox(-514.34, 3.68, 54.4, -514.24, 3.90, 57.2, wumartBlue, wumartBlue);
    for (let z = 45.2; z <= 53.2; z += 1.15) {
      b.addBox(-514.34, 3.78, z, -514.24, 4.24, z + 0.72, pureWhite, pureWhite);
    }
    b.addBox(-512.2, 3.72, 60.88, -509.8, 4.35, 60.98, wumartBlue, wumartBlue);
    b.addBox(-509.4, 3.95, 60.88, -506.2, 4.36, 60.98, wumartRed, wumartRed);
    for (let x = -505.2; x <= -494.8; x += 1.35) {
      b.addBox(x, 3.78, 60.88, x + 0.85, 4.24, 60.98, pureWhite, pureWhite);
    }

    // West 美食一条街 1F Shopfronts (Photos #7 & #8 left!):
    // 1) 茉酸奶 MORE YOGURT (Z in [51.8, 60.2])
    b.addBox(-514.22, 2.48, 51.8, -514.0, 3.38, 60.2, pureWhite, pureWhite);
    b.addBox(-514.28, 2.56, 52.4, -514.18, 2.96, 59.6, yogurtGreen, yogurtGreen);
    b.addBox(-514.32, 2.62, 57.8, -514.16, 3.28, 59.0, yogurtGreen, yogurtGreen);
    // 2) 夸父炸串 (Z in [44.0, 51.8])
    b.addBox(-514.22, 2.48, 44.0, -514.0, 3.38, 51.8, kuafuYellow, kuafuYellow);
    b.addBox(-514.28, 2.66, 48.8, -514.16, 3.22, 50.0, wumartRed, wumartRed);
    // 3) 小果匠 at SW corner of the 1-story building + dark-green sloped retractable awning (Photo #8 left foreground!)
    b.addBox(-514.22, 2.55, 36.4, -514.0, 4.55, 43.8, pureWhite, pureWhite);
    b.addBox(-514.26, 3.45, 36.6, -514.18, 3.78, 43.6, fruitGreen, fruitGreen);
    b.addBox(-514.26, 3.02, 36.6, -514.18, 3.32, 43.6, kuafuYellow, kuafuYellow);
    b.addQuad([-514.0, 2.88, 36.6], [-514.0, 2.88, 43.6], [-515.15, 2.48, 43.6], [-515.15, 2.48, 36.6], darkAwning);

    // Glowing 1F glass storefronts & automatic supermarket doors
    b.addWindowRowX(37.0, 59.8, 0.25, 2.42, -514.04, false, 7, 0.20, 96);
    b.addWindowRowZ(-512.8, -493.6, 0.25, 3.25, 60.64, true, 6, 0.24, 96);
    b.addWindowRowX(38.5, 58.5, 0.85, 3.25, -492.36, true, 5, 0.35, 96);
    return b.toPart();
  }

  // 5. 澡堂 -> 大浴室及美食一条街南段商业楼 (肯德基 KFC / 好邻居, bnu_2026_kfc_alley.png & bnu_true_sat_sw_dining.jpg)
  if (nodeName === '澡堂') {
    const upperPerf = packRGBA(232, 234, 236, 22);
    const kfcRed = packRGBA(206, 34, 48, 26);
    const darkFluted = packRGBA(36, 38, 42, 20);
    const martOrange = packRGBA(236, 118, 36, 24);
    const brownLouvers = packRGBA(136, 98, 76, 18);

    b.addBox(-514.0, 0, -12.6, -492.4, 4.45, 31.4, darkFluted, sageRoof, true);
    b.addBox(-514.0, 4.45, -12.6, -492.4, 9.45, 31.4, upperPerf, sageRoof, true);
    b.addBox(-514.15, 9.20, -12.75, -492.25, 9.65, 31.55, pureWhite, silverDeck);
    // Central rooftop mechanical louver deck matching bnu_true_sat_sw_dining.jpg
    b.addBox(-508.0, 9.65, 14.0, -497.5, 10.75, 23.5, brownLouvers, brownLouvers, true);

    // 2F windows
    b.addWindowRowX(-11.0, 29.8, 5.25, 7.95, -514.04, false, 9, 0.35, 96);
    b.addWindowRowX(-11.0, 29.8, 5.25, 7.95, -492.36, true, 9, 0.35, 96);
    b.addWindowRowZ(-512.5, -493.9, 5.25, 7.95, -12.64, false, 5, 0.35, 96);

    // 1F Crimson "肯德基 KFC + K COFFEE" storefront along West 美食一条街 & North/South corners (bnu_2026_kfc_alley.png!)
    b.addBox(-514.28, 3.15, 6.0, -514.0, 4.38, 31.2, kfcRed, pureWhite);
    b.addBox(-514.34, 3.32, 14.5, -514.22, 4.22, 16.5, pureWhite, pureWhite); // KFC Colonel shield
    for (const kz of [21.5, 23.5, 25.5]) {
      b.addBox(-514.34, 3.45, kz - 0.55, -514.22, 4.08, kz + 0.55, pureWhite, pureWhite);
    }
    // South-west "好邻居" orange/green convenience fascia
    b.addBox(-514.28, 3.15, -12.4, -514.0, 4.38, 6.0, martOrange, pureWhite);
    b.addWindowRowX(-11.0, 29.8, 0.85, 3.02, -514.04, false, 9, 0.28, 96);
    b.addWindowRowZ(-512.5, -493.9, 0.85, 3.02, -12.64, false, 5, 0.28, 96);
    return b.toPart();
  }

  // 6. 学生第六食堂 · 留学生食堂 (East Gate 励耘学苑内, Photo #11 bnu_2026_xue6_intl.png!):
  //    North facade at Z = 289.0 facing the 289..326 courtyard: light-grey granite piers,
  //    4-story blue-reflective glass curtain wall with 3 wide crimson-red horizontal-louver columns,
  //    projecting champagne-bronze glass vestibule, vertical "学生第六食堂" & rooftop "留学生食堂"!
  if (nodeName === '留学生食堂') {
    const pearlGranite = packRGBA(214, 210, 200, 22);
    const crimsonLouver = packRGBA(168, 34, 42, 28);
    const signRed = packRGBA(212, 30, 28, 30);
    const champagneFrame = packRGBA(158, 142, 108, 34);
    const glassBlue = packRGBA(64, 106, 146, 96);

    // Main 4-story mass (X in [94.5, 129.5], Z in [261.0, 289.0], Y = 0..13.1m)
    b.addBox(94.5, 0, 261.0, 129.5, 0.72, 289.0, plinth, plinth, true);
    b.addBox(94.5, 0.72, 261.0, 129.5, 12.85, 289.0, pearlGranite, lightDeck, true);
    b.addBox(94.35, 12.65, 260.85, 129.65, 13.15, 289.15, pureWhite, lightDeck);
    // 2-story white West link wing visible on right side of bnu_2026_xue6_intl.png
    b.addBox(93.5, 0, 274.0, 94.5, 7.6, 288.6, pureWhite, lightDeck, true);
    // Central rooftop skylight penthouse
    b.addBox(105.0, 13.15, 269.5, 119.0, 14.85, 279.5, whiteTrim, silverDeck, true);

    // North Main Facade (Z = 289.0, facing +Z):
    // Central 4-story blue-reflective glass curtain wall (X in [102.6, 123.4], Y in [0.9, 12.45])
    b.addBox(102.6, 0.85, 288.85, 123.4, 12.50, 289.03, darkFrame, darkFrame, true);
    for (const [wy0, wy1] of [[1.05, 3.85], [4.25, 6.85], [7.15, 9.65], [9.95, 12.35]]) {
      b.addWindowRowZ(103.0, 123.0, wy0, wy1, 289.06, true, 7, 0.16, 96);
    }
    // 3 Iconic Vertical Crimson-Red Sun-Shading Louver Columns across 2F-4F (bnu_2026_xue6_intl.png!)
    for (const [lx0, lx1] of [[105.4, 108.6], [111.4, 114.6], [117.4, 120.6]]) {
      b.addBox(lx0, 4.15, 289.06, lx0 + 0.14, 12.45, 289.24, crimsonLouver, crimsonLouver, true);
      b.addBox(lx1 - 0.14, 4.15, 289.06, lx1, 12.45, 289.24, crimsonLouver, crimsonLouver, true);
      for (let ly = 4.25; ly <= 12.35; ly += 0.34) {
        b.addBox(lx0, ly, 289.08, lx1, ly + 0.14, 289.26, crimsonLouver, crimsonLouver);
      }
    }
    // Right Pier (West, X in [94.5, 102.6], viewer's right when looking South): 6 vertical red characters "学 生 第 六 食 堂"
    const x6Chars = [GLYPHS.xue, GLYPHS.sheng, GLYPHS.di, GLYPHS.liu6, GLYPHS.shi, GLYPHS.tang];
    for (let ci = 0; ci < 6; ci++) {
      b.addCharReliefZ(98.5, 10.6 - ci * 1.18, 289.04, true, 0.72, signRed, x6Chars[ci]);
    }
    // Left Pier (East, X in [123.4, 129.5], viewer's left): bronze Japanese Restaurant emblem
    b.addBox(125.8, 6.4, 289.02, 127.0, 7.6, 289.12, champagneFrame, champagneFrame);

    // Projecting 1F Champagne-Bronze Framed Glass Entrance Vestibule (X in [107.2, 120.8], Z in [289.0, 292.1])
    b.addBox(107.2, 0.45, 289.0, 120.8, 3.92, 292.1, champagneFrame, silverDeck, true);
    b.addWindowRowZ(107.6, 120.4, 0.55, 3.72, 292.14, true, 5, 0.14, 96);
    b.addWindowRowX(289.3, 291.8, 0.55, 3.72, 107.16, false, 2, 0.14, 96);
    b.addWindowRowX(289.3, 291.8, 0.55, 3.72, 120.84, true, 2, 0.14, 96);
    b.addBox(107.3, 1.55, 292.12, 120.7, 1.78, 292.18, glassBlue, glassBlue); // blue glass safety waist stripe
    for (let st = 0; st < 3; st++) {
      b.addBox(106.8, 0, 292.1 + st * 0.42, 121.2, (3 - st) * 0.15, 292.55 + st * 0.42, lightDeck, silverDeck, true);
    }

    // Rooftop Freestanding Red 3D Sign "留 学 生 食 堂 / International Student Canteen" (bnu_2026_xue6_intl.png!)
    b.addBox(106.2, 13.15, 288.65, 119.8, 13.62, 288.88, signRed, warmGlow);
    const lxsChars = [GLYPHS.liu, GLYPHS.xue, GLYPHS.sheng, GLYPHS.shi, GLYPHS.tang];
    for (let ci = 0; ci < 5; ci++) {
      // Facing North (+Z): viewer looking South reads left-to-right = East-to-West (118.2 -> 107.8)
      const cx = 118.2 - ci * 2.6;
      b.addBox(cx - 0.08, 13.15, 288.55, cx + 0.08, 14.85, 288.70, darkFrame, darkFrame, true);
      b.addCharReliefZ(cx, 14.42, 288.82, true, 1.02, signRed, lxsChars[ci]);
    }

    // South, East & West dining windows
    for (const [wy0, wy1] of [[1.4, 3.8], [5.0, 7.4], [8.6, 11.0]]) {
      b.addWindowRowZ(96.2, 127.8, wy0, wy1, 260.96, false, 7, 0.48, 96);
      b.addWindowRowX(262.8, 287.2, wy0, wy1, 94.46, false, 5, 0.48, 96);
      b.addWindowRowX(262.8, 287.2, wy0, wy1, 129.54, true, 5, 0.48, 96);
    }
    return b.toPart();
  }

  return null;
}

(async () => {
const { MeshoptDecoder } = await import(pathToFileURL(meshoptPath).href);
await MeshoptDecoder.ready;

fs.mkdirSync(path.dirname(outFile), { recursive: true });
const out = fs.openSync(outFile, 'w');
function writeInt(n) { const b = Buffer.alloc(4); b.writeInt32LE(n, 0); fs.writeSync(out, b); }

const LAYERS = [
  'square', 'hall', 'district', 'gate', 'library', 'ground', 'street', 'roads',
  'homes', 'north', 'south', 'science', 'academy', 'bell', 'details', 'stadium',
  'peony', 'plants', 'life', 'canopy', 'trees', 'court', 'garden'
];

const MIN_X = -760, MAX_X = 225, MIN_Z = -275, MAX_Z = 845;

const TYPES = {
  5120: [1, 'getInt8'], 5121: [1, 'getUint8'],
  5122: [2, 'getInt16'], 5123: [2, 'getUint16'],
  5125: [4, 'getUint32'], 5126: [4, 'getFloat32']
};

function materialTag(m, layerName, nodeName) {
  if (!m) return 10;
  const mn = m.name || '';
  const nn = nodeName || '';
  // Biology Garden fixes (prevent blinding grey concrete slab over NW Bio Garden)
  if (mn === 'Biology | ground cover') return 175;
  if (mn === 'Biology | tilled soil') return 208;
  if (/Biology \| diffuse glass/i.test(mn)) return 96;
  if (mn === 'H · 半透磨砂采光顶') return 96;
  if (mn === 'H · 筒灯' || mn === 'H · 办公室灯管' || mn === '体育馆 | 灯盘') return 252;
  // Illuminated / metallic landmark plaques & calligraphy letters
  if (/SG • 磨砂银色题字|东门 · 门牌|图书馆 · 卷边|拉丝题名/i.test(mn) ||
      /Sign \| (邱季端体育馆|京师大厦|科|技|楼)|堂额 \| 阳文|竖题校名和木铎校徽|校徽 · /i.test(nn)) {
    return 80;
  }

  const ext = m.extras || {};
  const imgs = ext.images || [];
  const img = imgs.length > 0 ? imgs[0] : '';
  if (img === 'stone.jpg') return 140;
  if (img === 'turf.jpg') return 175;
  if (img === 'gravel.jpg') return 208;
  if (img === 'Botany \u2022 Venation') return 240;
  const pbr = m.pbrMetallicRoughness || {};
  const rough = pbr.roughnessFactor !== undefined ? pbr.roughnessFactor : 0.75;
  const metal = pbr.metallicFactor !== undefined ? pbr.metallicFactor : 0.0;
  if (/透光板|磨砂镜|灯罩/i.test(mn)) return 252;
  const isDorm = layerName === 'homes' || layerName === 'south' || /学\d|宿舍|公寓|兰蕙|新松|励耘|丽泽|乐育|留学生|专家/i.test(nn);
  if (/窗后阴影/i.test(mn)) return isDorm ? 112 : 96;
  if ((ext.transmission || 0) > 0.05 || /玻璃|窗玻|馆玻|glaz|glass/i.test(mn)) return isDorm ? 112 : 96;
  if (metal >= 0.4 || rough <= 0.22 || /铜|bronze|古金|金箔|金属.*铎/i.test(mn)) return 80;
  return Math.max(0, Math.min(55, Math.round((1 - rough) * 55)));
}

// Per-material & per-vertex architectural palette calibration matching real BNU satellite & ground photos
function calibrateVertexRGBA(baseRgb, tag, mName, layerName, nodeName, wx, wy, wz, ny, minB, maxB) {
  let [r, g, b] = baseRgb;

  // 1. Five-Star Red Flag (stripped image texture left white baseColorFactor in square.glb & stadium.glb)
  if (/旗面 • 朱红涤纶/.test(mName)) {
    // Golden canton highlight near top-hoist corner
    if (wy > maxB[1] - 0.85 && wx < minB[0] + 0.95) return packRGBA(246, 206, 46, 22);
    return packRGBA(218, 34, 28, 18);
  }

  // 2. NW Biology Garden (garden.glb): lush experimental plots, dark soil & muted garden walks
  if (layerName === 'garden') {
    if (mName === 'Biology | ground cover') return packRGBA(92, 134, 78, 175);
    if (mName === 'Biology | tilled soil') return packRGBA(78, 63, 49, 208);
    if (mName === 'Biology | court pavers') return packRGBA(132, 134, 130, 140);
    if (/Biology \| diffuse glass/i.test(mName)) return packRGBA(172, 208, 206, 96);
  }

  // 3. Southwest Student Dorms (学5~15, 学17~18): fix wrong red roofs -> BNU slate-grey tiles & crimson/white brick bays
  if (SW_GREY_TILE_DORM_NODES.has(nodeName)) {
    if (/筒瓦/.test(mName)) {
      const ridge = wy > maxB[1] - 0.45;
      return ridge ? packRGBA(162, 170, 176, 26) : packRGBA(102, 112, 120, 22);
    }
    if (/水泥线脚/.test(mName)) return packRGBA(230, 225, 212, 18);
    if (/墙裙/.test(mName)) return packRGBA(126, 130, 134, 16);
    if (/时代分层/.test(mName)) {
      // Crisp white corner pilasters, rhythmic 7.6m bay pilasters, and horizontal floor cornices (06-Dorm-8.jpg)
      const nearEndX = Math.min(wx - minB[0], maxB[0] - wx) < 2.1;
      const nearEndZ = Math.min(wz - minB[2], maxB[2] - wz) < 2.1;
      const longCoord = (maxB[0] - minB[0]) >= (maxB[2] - minB[2]) ? wx : wz;
      const bayRib = Math.abs(((longCoord % 7.6) + 7.6) % 7.6 - 3.8) < 0.34;
      const floorBand = (wy > 3.1 && Math.abs((wy % 3.35) - 0.16) < 0.17) || wy > maxB[1] - 4.2;
      if ((nearEndX && nearEndZ) || bayRib || floorBand) return packRGBA(226, 221, 208, 18);
      return packRGBA(158, 74, 62, 14);
    }
  }

  // 4. West High-Rise Dorms & Modern Towers (学1~4, 学16, 田家炳, 兰蕙): vertical terracotta & ivory curtain ribs
  if (WEST_HIGHRISE_TOWER_NODES.has(nodeName)) {
    if (/时代分层/.test(mName)) {
      const topCrown = wy > maxB[1] - 3.4;
      const rib = Math.abs((((wx + wz * 0.5) % 4.2) + 4.2) % 4.2 - 2.1) < 0.48;
      const corner = Math.min(wx - minB[0], maxB[0] - wx) < 2.3 && Math.min(wz - minB[2], maxB[2] - wz) < 2.3;
      if (topCrown || rib || corner) return packRGBA(228, 224, 214, 20);
      return packRGBA(174, 84, 68, 16);
    }
    if (/平屋面/.test(mName)) {
      return wy > maxB[1] - 1.6 ? packRGBA(212, 214, 212, 20) : packRGBA(164, 168, 170, 16);
    }
  }

  // 4b. 兰蕙公寓 (Photo #9 bnu_2026_lanhui.png): warm brown rusticated granite base (Y < 6.4m) + cream-beige tile tower!
  if (nodeName === '兰蕙公寓') {
    if (/平屋面/.test(mName)) return packRGBA(172, 176, 178, 18);
    if (/时代分层|墙裙|水泥线脚/.test(mName)) {
      if (wy < 6.35) return packRGBA(144, 108, 92, 18);
      const band = Math.abs((wy % 3.2) - 0.16) < 0.18;
      return band ? packRGBA(236, 230, 218, 20) : packRGBA(222, 210, 192, 18);
    }
  }
  // 4c. Darken exterior continuous earth base (#345) so deleted 家属区 outside school walls renders as clean dark slate!
  if (nodeName === '城区地表 | 连续街底') {
    return packRGBA(36, 42, 48, 10);
  }
  // 5. Enrich red-tile heritage courtyards inside campus (1~3号院)
  if (/[123]号院/.test(nodeName) && /筒瓦 • 砖红/.test(mName)) {
    return wy > maxB[1] - 0.4 ? packRGBA(214, 100, 76, 24) : packRGBA(188, 76, 56, 20);
  }

  // 6. Heritage Teaching Buildings (教二, 教十, 教八, 教四, 教九, 教三, 教七)
  if (/^教[二三四七八九十]楼/.test(nodeName)) {
    if (/双坡屋脊/.test(nodeName) || /筒瓦 • 青灰/.test(mName)) {
      // Fix 教二/教十 pitched roof material (was mistakenly dark shadow-groove) -> celadon-slate glazed tile!
      if (/浅色压顶|水泥线脚/.test(mName) || wy > maxB[1] - 0.38) return packRGBA(178, 190, 186, 28);
      return packRGBA(98, 124, 118, 28);
    }
    if (/老教室 • 水刷石|浅米涂料|时代分层/.test(mName)) return packRGBA(212, 208, 196, 18);
    if (/浅色压顶/.test(mName)) return packRGBA(228, 225, 216, 20);
  }

  // 7. 京师大厦 (SE corner): eliminate dark overlapping tar/trench lines -> crisp warm champagne granite & silver deck
  if (/^京师大厦/.test(nodeName)) {
    if (/屋面 • 卷材|内天沟|沥青搭接边|旧锌皮|找坡抹角/.test(mName)) return packRGBA(198, 196, 190, 22);
    if (/京师大厦 • 暖砂岩/.test(mName)) return packRGBA(220, 192, 152, 24);
    if (/浅色压顶/.test(mName)) return packRGBA(236, 230, 218, 26);
  }
  if (nodeName === 'Sign | 京师大厦') return packRGBA(246, 204, 112, 252);

  // 8. 邱季端体育馆 (stadium.glb): bright silver-white main square roof & luminous brushed title
  if (/^邱季端/.test(nodeName)) {
    if (mName === '体育馆 | 防水屋面') return packRGBA(226, 229, 232, 24);
    if (mName === '体育馆 | 深蓝灰氟碳铝板' && ny > 0.65) return packRGBA(202, 210, 216, 28);
  }
  if (/Sign \| (邱季端体育馆|邱 季 端)/.test(nodeName)) return packRGBA(248, 240, 224, 80);

  // 9. 四合院 (court.glb): brighten pitch-black tiles & dark mud walls to heritage slate-grey & warm courtyard plaster
  if (layerName === 'court') {
    if (/青瓦|筒瓦/.test(mName)) return packRGBA(112, 120, 126, 22);
    if (/水刷墙面|褪色粉灰/.test(mName)) return packRGBA(196, 190, 178, 16);
  }

  // 10. 前主楼 (hall.glb) & 图书馆/后主楼 (library.glb) & 京师学堂 (academy.glb) & 东门 (gate.glb)
  if (layerName === 'hall') {
    if (mName === 'H · 花岗岩 · 浅暖灰' || mName === 'H · 铝板 · 象牙白' || mName === 'H · 檐头 · 暖灰') {
      return packRGBA(224, 218, 206, 24);
    }
    if (mName === 'H · 半透磨砂采光顶') return packRGBA(178, 206, 222, 96);
    if (mName === 'H · 屋面 · 水泥砖') return packRGBA(192, 195, 192, 20);
  }
  if (layerName === 'library') {
    if (/馆石 \/ (暖灰花岗岩|檐口|题名带)/.test(mName)) return packRGBA(226, 218, 206, 24);
    if (/图书馆 · 卷边|校徽 · /.test(nodeName)) return packRGBA(250, 234, 188, 252);
  }
  if (layerName === 'academy') {
    if (/堂额 \| 阳文|东墙 • [京師學堂]/.test(nodeName)) return packRGBA(242, 202, 108, 252);
    if (/堂额 \| 斜挂铜胎|四隅斜接/.test(nodeName)) return packRGBA(74, 48, 34, 26);
  }
  if (layerName === 'gate') {
    if (/^SG • [北京师范大学]$|竖题校名和木铎校徽|Sign \| (19|BEIJING)/.test(nodeName)) {
      return packRGBA(246, 238, 218, 80);
    }
  }
  if (layerName === 'science' && /Sign \| [科技楼启功]/.test(nodeName)) {
    return packRGBA(246, 216, 136, 252);
  }
  if (nodeName === '敬文讲堂' && /时代分层|平屋面|水泥线脚/.test(mName)) {
    return packRGBA(228, 224, 214, 20);
  }

  return packRGBA(r, g, b, tag);
}

// Append real BNU 3D roofs, skylights, facade ribs, pergolas, moon gates & kiosks into host building mesh slots!
function appendNodeEnhancements(parts, layerName, nodeName, minB, maxB) {
  const b = new ArchBuilder();
  const redTile = packRGBA(190, 76, 56, 22);
  const redRidge = packRGBA(218, 104, 78, 26);
  const greyTile = packRGBA(102, 112, 120, 22);
  const greyRidge = packRGBA(164, 172, 178, 26);
  const celadonTile = packRGBA(96, 122, 116, 28);
  const celadonRidge = packRGBA(176, 188, 184, 30);
  const creamFascia = packRGBA(232, 227, 214, 18);
  const ivoryStone = packRGBA(232, 228, 218, 20);

  // 1. 兰蕙公寓 & 兰蕙餐厅门厅 (Photo #9 bnu_2026_lanhui.png) + 北侧一层学生服务区商店 (天猫校园 24h, Photo #10 bnu_2026_tmall.png)
  if (nodeName === '兰蕙公寓') {
    const rustGranite = packRGBA(144, 108, 92, 18);
    const creamCanopy = packRGBA(228, 220, 204, 22);
    const silverPortal = packRGBA(206, 212, 216, 80);
    const bronzeSign = packRGBA(168, 128, 68, 80);
    const tmallWhite = packRGBA(244, 246, 248, 22);
    const tmallRed = packRGBA(218, 32, 42, 26);
    const darkShop = packRGBA(42, 46, 52, 28);

    // East entrance podium of 兰蕙公寓 / 兰蕙餐厅 (X = -659.9, Z in [15.0, 29.0])
    b.addBox(-660.2, 0, 15.0, -659.2, 6.3, 29.0, rustGranite, creamCanopy, true);
    b.addWindowRowX(16.0, 19.2, 1.1, 2.8, -659.16, true, 2, 0.16, 96);
    b.addWindowRowX(24.8, 28.0, 1.1, 2.8, -659.16, true, 2, 0.16, 96);
    b.addWindowRowX(16.0, 28.0, 3.8, 5.5, -659.16, true, 3, 0.45, 96);
    // Projecting beveled cream-stone canopy ("兰蕙公寓 LAN HUI APARTMENT BUILDING")
    b.addBox(-659.9, 6.3, 15.4, -657.3, 7.72, 28.6, creamCanopy, creamCanopy);
    b.addBox(-657.28, 6.65, 26.2, -657.18, 7.45, 27.4, bronzeSign, bronzeSign);
    for (let z = 18.2; z <= 24.8; z += 2.1) {
      b.addBox(-657.28, 6.82, z - 0.45, -657.18, 7.36, z + 0.45, bronzeSign, bronzeSign);
    }
    // Brushed stainless-steel 1F entrance portal ("兰蕙餐厅")
    b.addBox(-659.2, 0, 19.6, -658.2, 3.62, 24.4, silverPortal, silverPortal, true);
    b.addWindowRowX(20.1, 23.9, 0.2, 2.85, -658.16, true, 2, 0.14, 96);

    // Standalone 1-story 学生服务区商店 / 天猫校园 24h north of 兰蕙公寓 (X in [-686.0, -661.2], Z in [63.2, 69.6])
    const storeDeck = packRGBA(192, 196, 200, 20);
    b.addBox(-686.0, 0, 63.2, -661.2, 4.32, 69.6, darkShop, storeDeck, true);
    b.addBox(-686.12, 4.18, 63.08, -661.08, 4.38, 69.62, tmallWhite, storeDeck);
    // White & red Tmall fascia board ONLY along North & East street fronts (preserving clean silver-grey roof!)
    b.addBox(-686.15, 3.02, 69.55, -661.05, 4.36, 69.82, tmallWhite, tmallWhite);
    b.addBox(-686.18, 4.24, 69.58, -661.02, 4.38, 69.86, tmallRed, tmallRed);
    b.addBox(-686.18, 3.00, 69.58, -661.02, 3.12, 69.86, tmallRed, tmallRed);
    // Red Tmall barcode emblem + "天猫校园 | 24h" relief + red circular 24H badge facing North (立身路 / 学5楼)
    b.addBox(-665.8, 3.35, 69.82, -663.6, 4.02, 69.92, tmallRed, tmallRed);
    for (let x = -676.5; x <= -667.2; x += 1.65) {
      b.addBox(x, 3.42, 69.82, x + 0.95, 3.96, 69.92, darkShop, darkShop);
    }
    b.addBox(-680.5, 3.35, 69.82, -679.3, 4.02, 69.92, tmallRed, tmallRed);
    b.addWindowRowZ(-684.8, -662.4, 0.2, 2.88, 69.64, true, 7, 0.18, 96);
  }

  // 1b. Append new stepped North & Northeast School Perimeter Fence onto 新街口外大街 · 围栏
  if (nodeName === '新街口外大街 · 围栏') {
    const chain = [
      [164.2, 366.8], [-186.8, 366.8], [-186.8, 541.6], [-318.0, 541.6],
      [-318.0, 666.6], [-466.5, 666.6], [-466.5, 748.6], [-667.5, 748.6],
      [-667.5, 543.8], [-702.6, 543.8]
    ];
    for (let i = 0; i < chain.length - 1; i++) {
      buildCampusFenceSegment(b, chain[i][0], chain[i][1], chain[i + 1][0], chain[i + 1][1]);
    }
  }

  // 2. South Dorms 学10, 学11, 学15 (restore missing traditional slate-grey pitched hipped roofs matching 学12~14)
  if (SW_ADD_GREY_PITCHED_ROOF.has(nodeName)) {
    b.addHippedRoof(minB[0], maxB[0], minB[2], maxB[2], 19.8, 3.45, 0.65, greyTile, greyRidge, creamFascia, 0, 112);
  }

  // 3. 学17楼 & 学18楼: central flat solar-panel & equipment deck matching 01-卫星特写!
  if (nodeName === '学17楼' || nodeName === '学18楼') {
    const cx = 0.5 * (minB[0] + maxB[0]);
    const deckRgba = packRGBA(174, 178, 180, 18);
    const panelRgba = packRGBA(46, 72, 104, 80);
    b.addBox(cx - 8.4, 20.0, 116.0, cx + 8.4, 24.35, 159.5, deckRgba, deckRgba, true);
    for (let pz = 119.5; pz <= 155.0; pz += 5.2) {
      b.addBox(cx - 6.6, 24.35, pz, cx - 0.8, 24.75, pz + 3.2, deckRgba, panelRgba, true);
      b.addBox(cx + 0.8, 24.35, pz, cx + 6.6, 24.75, pz + 3.2, deckRgba, panelRgba, true);
    }
  }

  // 4. Heritage Teaching Buildings (教八楼, 教四楼, 教九楼, 教三楼): 3D overhanging celadon-grey hip-and-gable roofs!
  if (HERITAGE_TEACHING_ADD_ROOF.has(nodeName)) {
    b.addHippedRoof(minB[0], maxB[0], minB[2], maxB[2], 19.35, 4.15, 0.88, celadonTile, celadonRidge, ivoryStone, 0, 96);
  }

  // 5. 学八楼 Courtyard White Pergola Corridor & Circular Moon Gate + Motto Plaques (06-Dorm-8.jpg & BNU.mp4 00:54)
  // Spans X in [-443.8, -388.2] at Z = 30.2 (south courtyard mouth of 学8楼, clear 4.6m opening at X = -416.0)
  if (nodeName === '学8楼') {
    const whiteWood = packRGBA(238, 236, 230, 22);
    const whiteTileWall = packRGBA(224, 222, 216, 18);
    const redBrickCap = packRGBA(164, 76, 58, 20);
    const plaqueGold = packRGBA(234, 188, 86, 24);
    const plaqueStroke = packRGBA(78, 44, 26, 26);
    b.addMoonGateScreenZ(-416.0, 30.2, 27.8, 0.48, 3.05, 2.30, whiteTileWall, whiteWood, redBrickCap);
    // White overhead pergola rafters & columns along south face of the courtyard wall (Z = 28.1..30.6)
    for (let px = -442.5; px <= -389.5; px += 4.4) {
      if (Math.abs(px - (-416.0)) < 2.6) continue;
      b.addBox(px - 0.16, 0, 28.2, px + 0.16, 3.22, 28.52, whiteWood, whiteWood, true);
    }
    // Longitudinal pergola beams (split cleanly across the moon gate crown)
    b.addBox(-443.8, 3.16, 28.25, -418.4, 3.38, 28.55, whiteWood, whiteWood);
    b.addBox(-413.6, 3.16, 28.25, -388.2, 3.38, 28.55, whiteWood, whiteWood);
    for (let rx = -443.5; rx <= -388.5; rx += 1.15) {
      const yRafter = Math.abs(rx - (-416.0)) < 2.6 ? 3.56 : 3.36;
      b.addBox(rx - 0.08, yRafter, 27.85, rx + 0.08, yRafter + 0.16, 31.05, whiteWood, whiteWood);
    }
    // 8 motto character plaques ("学 为 人 师" on west wall, "行 为 世 范" on east wall)
    const plaqueXs = [-436.5, -431.5, -426.5, -421.5, -410.5, -405.5, -400.5, -395.5];
    for (const qx of plaqueXs) {
      b.addBox(qx - 0.52, 1.45, 29.88, qx + 0.52, 2.28, 29.96, plaqueStroke, plaqueStroke);
      b.addBox(qx - 0.44, 1.53, 29.84, qx + 0.44, 2.20, 29.90, plaqueGold, plaqueGold);
    }
  }

  // 6. 曦园 Circular Moon Gate & Lattice Windows aligned south of 京师学堂 portal (04-Xiyuan.jpg)
  // Placed at X = -240.0, Z = 196.5 so looking north frames 京师学堂's main entrance & plaque directly!
  if (nodeName === '京师学堂 | 北厅 • 内外承重结构') {
    const greyBrick = packRGBA(146, 148, 152, 16);
    const whiteTrim = packRGBA(232, 232, 228, 20);
    const redAccent = packRGBA(158, 66, 54, 18);
    b.addMoonGateScreenZ(-240.0, 196.5, 5.6, 0.46, 3.15, 1.88, greyBrick, whiteTrim, redAccent);
    // White arched "曦园" crest stone above moon gate
    b.addBox(-241.1, 3.35, 196.20, -238.9, 3.88, 196.80, whiteTrim, whiteTrim);
    // Left & right traditional white lattice window grilles (漏窗) inside the wing walls
    for (const lx of [-243.6, -236.4]) {
      b.addBox(lx - 0.85, 0.95, 196.22, lx + 0.85, 2.55, 196.78, whiteTrim, whiteTrim);
      b.addBox(lx - 0.68, 1.12, 196.20, lx + 0.68, 2.38, 196.80, packRGBA(68, 74, 80, 14), whiteTrim);
      b.addBox(lx - 0.07, 1.12, 196.18, lx + 0.07, 2.38, 196.82, whiteTrim, whiteTrim);
      b.addBox(lx - 0.68, 1.70, 196.18, lx + 0.68, 1.84, 196.82, whiteTrim, whiteTrim);
    }
  }

  // 7. 敬文讲堂 (12-Jingwen.jpg): Modernist vertical ribs, upper waffle clerestory, crimson art grille & west portico stairs!
  if (nodeName === '敬文讲堂') {
    const jwStone = packRGBA(230, 226, 216, 20);
    const jwRecess = packRGBA(84, 88, 92, 16);
    const jwRedArt = packRGBA(198, 36, 34, 28);
    const jwGoldStar = packRGBA(238, 192, 68, 80);
    // Parapet & vertical modernist facade fins along South (Z=241.9) and West (X=-176.4)
    b.addBox(-176.6, 9.8, 241.7, -143.4, 11.2, 272.3, jwStone, packRGBA(202, 200, 194, 18), true);
    for (let fx = -174.5; fx <= -145.5; fx += 3.6) {
      b.addBox(fx - 0.24, 0, 241.55, fx + 0.24, 11.0, 242.0, jwStone, jwStone, true);
      // Upper square waffle clerestory recesses between fins (Y = 7.6..10.3)
      if (fx + 3.2 <= -145.0) {
        for (const wy0 of [7.8, 9.1]) {
          for (const dx of [0.85, 1.85, 2.75]) {
            b.addBox(fx + dx - 0.34, wy0, 241.66, fx + dx + 0.34, wy0 + 0.86, 241.95, jwRecess, jwRecess);
          }
        }
      }
    }
    // Iconic crimson-red vertical art grille installation on SW facade + golden emblem on SE (12-Jingwen.jpg)
    for (let rx = -174.2; rx <= -167.2; rx += 0.58) {
      b.addBox(rx - 0.11, 4.2, 241.36, rx + 0.11, 11.35, 241.56, jwRedArt, jwRedArt);
    }
    b.addBox(-148.6, 7.6, 241.42, -146.8, 9.4, 241.62, jwGoldStar, jwGoldStar);
    // Exterior west stepped grand portico & columns (tucked cleanly within X = [-180.6, -176.4], clear of 京师路 X=-192)
    b.addBox(-180.6, 0, 245.5, -176.4, 4.6, 252.5, jwStone, jwStone, true);
    for (let s = 0; s < 8; s++) {
      const sy1 = (s + 1) * 0.56;
      const sz0 = 242.0 + s * 0.45;
      b.addBox(-180.4, 0, sz0, -176.5, sy1, sz0 + 0.48, jwStone, jwStone, true);
    }
  }

  // 8. 牡丹园 Dark-Green Wooden Wisteria Pergola & Garden Benches (13-Garden.jpg)
  if (nodeName === '牡丹园 | 西侧花架 • 木椽与石柱') {
    const greenWood = packRGBA(36, 78, 56, 22);
    const benchSeat = packRGBA(138, 102, 68, 20);
    const stonePed = packRGBA(178, 182, 184, 140);
    // U-shaped dark-green wooden pergola around north-central Peony Garden plaza (X in [-111, -91], Z in [145, 160])
    const arms = [
      [-111.0, -91.0, 157.4, 160.2], // North arm
      [-111.0, -108.2, 145.5, 157.4], // West arm
      [-93.8, -91.0, 145.5, 157.4]    // East arm
    ];
    for (const [ax0, ax1, az0, az1] of arms) {
      b.addBox(ax0, 2.86, az0, ax1, 3.04, az0 + 0.22, greenWood, greenWood);
      b.addBox(ax0, 2.86, az1 - 0.22, ax1, 3.04, az1, greenWood, greenWood);
      const alongX = (ax1 - ax0) >= (az1 - az0);
      if (alongX) {
        for (let x = ax0 + 0.4; x <= ax1 - 0.3; x += 3.8) {
          b.addBox(x - 0.13, 0, az0, x + 0.13, 2.90, az0 + 0.24, greenWood, greenWood, true);
          b.addBox(x - 0.13, 0, az1 - 0.24, x + 0.13, 2.90, az1, greenWood, greenWood, true);
        }
        for (let x = ax0 - 0.3; x <= ax1 + 0.3; x += 0.95) {
          b.addBox(x - 0.07, 3.04, az0 - 0.35, x + 0.07, 3.18, az1 + 0.35, greenWood, greenWood);
        }
      } else {
        for (let z = az0 + 0.4; z <= az1 - 0.3; z += 3.8) {
          b.addBox(ax0, 0, z - 0.13, ax0 + 0.24, 2.90, z + 0.13, greenWood, greenWood, true);
          b.addBox(ax1 - 0.24, 0, z - 0.13, ax1, 2.90, z + 0.13, greenWood, greenWood, true);
        }
        for (let z = az0 - 0.3; z <= az1 + 0.3; z += 0.95) {
          b.addBox(ax0 - 0.35, 3.04, z - 0.07, ax1 + 0.35, 3.18, z + 0.07, greenWood, greenWood);
        }
      }
    }
    // Central stepped stone pedestal & 4 surrounding wooden benches (13-Garden.jpg)
    b.addBox(-102.4, 0, 150.6, -99.6, 0.26, 153.4, stonePed, stonePed, true);
    b.addBox(-101.8, 0.26, 151.2, -100.2, 0.62, 152.8, stonePed, stonePed, true);
    b.addBox(-101.35, 0.62, 151.65, -100.65, 0.92, 152.35, stonePed, stonePed, true);
    for (const [bx, bz] of [[-105.5, 155.6], [-96.5, 155.6], [-106.8, 150.5], [-95.2, 150.5]]) {
      b.addBox(bx - 0.95, 0.42, bz - 0.28, bx + 0.95, 0.50, bz + 0.28, benchSeat, benchSeat);
      b.addBox(bx - 0.78, 0, bz - 0.20, bx - 0.64, 0.42, bz + 0.20, greenWood, greenWood, true);
      b.addBox(bx + 0.64, 0, bz - 0.20, bx + 0.78, 0.42, bz + 0.20, greenWood, greenWood, true);
    }
  }

  // 9. 北师报亭 (14-Kiosk.jpg & B/07-北师报亭): Dark-grey gable-roof kiosk with warm counter window & crimson fascia
  // Placed cleanly on paved plaza corner east of 京师路 (X in [-185.4, -181.4], Z in [89.2, 91.9])
  if (nodeName === '教九楼') {
    const kioskBody = packRGBA(64, 68, 74, 20);
    const kioskRoof = packRGBA(48, 52, 58, 24);
    const kioskTrim = packRGBA(198, 202, 206, 22);
    const kioskSign = packRGBA(192, 42, 36, 26);
    const kioskGlow = packRGBA(252, 214, 146, 252);
    b.addBox(-185.4, 0, 89.2, -181.4, 2.55, 91.9, kioskBody, kioskRoof, true);
    b.addHippedRoof(-185.4, -181.4, 89.2, 91.9, 2.55, 0.78, 0.36, kioskRoof, kioskTrim, kioskTrim, 0, 96);
    // Warm illuminated magazine counter window facing West toward 京师路
    b.addBox(-185.48, 0.92, 89.65, -185.38, 2.10, 91.45, kioskGlow, kioskGlow);
    b.addBox(-185.68, 0.84, 89.55, -185.40, 0.93, 91.55, kioskTrim, kioskTrim);
    // Crimson "北师报亭" signboard above counter
    b.addBox(-185.54, 2.16, 89.60, -185.40, 2.48, 91.50, kioskSign, kioskSign);
  }

  // 10. 邱季端体育馆: Central Rectangular Blue-Glass Atrium Skylight & Ribbed East Annex Roof (01-卫星特写)
  if (nodeName === '邱季端 • 主副馆内层及屋面') {
    const skyGlass = packRGBA(92, 152, 196, 96);
    const skyFrame = packRGBA(218, 224, 228, 80);
    b.addBox(-447.5, 24.1, 123.0, -417.5, 25.5, 147.0, skyFrame, skyGlass, true);
    for (let sx = -445.0; sx <= -420.0; sx += 3.5) {
      b.addBox(sx - 0.14, 25.48, 122.8, sx + 0.14, 25.68, 147.2, skyFrame, skyFrame);
    }
    // East annex louvered silver canopy ribs (X in [-400.5, -368.0], Z in [102.5, 154.0])
    for (let lx = -399.5; lx <= -387.5; lx += 1.6) {
      b.addBox(lx - 0.22, 23.85, 102.5, lx + 0.22, 24.25, 154.0, skyFrame, skyFrame);
    }
  }

  // 11. 京师大厦: Clean 45°-Angled Stepped Atrium Skylight Crown matching 02-卫星特写 SE corner!
  if (nodeName === '京师大厦 | 客房') {
    const champagne = packRGBA(228, 206, 172, 26);
    const atriumGlass = packRGBA(112, 166, 204, 96);
    const angle = -Math.PI / 4;
    b.addRotatedBoxY(103.5, 55.4, 57.6, 11.0, 22.0, 8.8, angle, champagne, packRGBA(216, 214, 208, 24));
    b.addRotatedBoxY(103.5, 57.5, 59.0, 11.0, 16.5, 4.4, angle, packRGBA(210, 216, 220, 80), atriumGlass);
  }

  // 12. 后主楼 99m High-Rise Tower (library.glb 教研区): Add lit evening windows & subtle crown beacon trim
  // so the 99m twin towers rise visibly behind 前主楼 at night (Cover.jpg & 18-Dusk.jpg)!
  if (nodeName === '教研区 / 楼板、核心筒与出挑底板') {
    for (let floor = 0; floor < 13; floor++) {
      const y0 = 38.0 + floor * 3.6;
      const y1 = y0 + 2.1;
      for (let col = -7; col <= 7; col++) {
        if (col === 0) continue;
        const x0 = col * 4.2 - 1.35;
        const x1 = col * 4.2 + 1.35;
        b.addFacadeWindowZ(x0, x1, y0, y1, 254.52, false, 96);
        b.addFacadeWindowZ(x0, x1, y0, y1, 282.48, true, 96);
      }
    }
    // Twin tower rooftop warm architectural cornice strip at Y = 97.6..98.8m
    const crownGlow = packRGBA(236, 216, 172, 252);
    b.addBox(-26.8, 97.8, 251.55, -13.2, 98.5, 251.85, crownGlow, crownGlow);
    b.addBox(13.2, 97.8, 251.55, 26.8, 98.5, 251.85, crownGlow, crownGlow);
  }

  const part = b.toPart();
  if (part) parts.push(part);
}

function rotateVec(q, a, b, c) {
  const x = q[0], y = q[1], z = q[2], w = q[3];
  const i = 2 * (y * c - z * b);
  const j = 2 * (z * a - x * c);
  const k = 2 * (x * b - y * a);
  return [a + w * i + y * k - z * j, b + w * j + z * i - x * k, c + w * k + x * j - y * i];
}

function mulQuat(a, b) {
  return [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]
  ];
}

let totalMeshes = 0, totalVerts = 0, totalTris = 0;

for (const name of LAYERS) {
  const ovPath = overrideDir ? path.join(overrideDir, name + '.glb') : '';
  const glbPath = (ovPath && fs.existsSync(ovPath)) ? ovPath : path.join(campusDir, name + '.glb');
  if (!fs.existsSync(glbPath)) { console.log('SKIP missing:', name); continue; }
  const file = fs.readFileSync(glbPath);
  const len = file.readUInt32LE(12);
  const d = JSON.parse(file.slice(20, 20 + len).toString('utf8'));
  const bin = file.slice(28 + len);
  const arrays = new Map();

  function getArray(id) {
    if (arrays.has(id)) return arrays.get(id);
    const a = d.accessors[id];
    const v = d.bufferViews[a.bufferView];
    const ext = v.extensions || {};
    const c = ext.EXT_meshopt_compression;
    if (!v.bytes) {
      if (c) {
        v.bytes = new Uint8Array(c.count * c.byteStride);
        MeshoptDecoder.decodeGltfBuffer(
          v.bytes, c.count, c.byteStride,
          bin.slice(c.byteOffset, c.byteOffset + c.byteLength),
          c.mode, c.filter
        );
      } else {
        v.bytes = bin.slice(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength);
      }
    }
    const view = new DataView(v.bytes.buffer, v.bytes.byteOffset, v.bytes.byteLength);
    const ti = TYPES[a.componentType];
    const size = ti[0], read = ti[1];
    const k = a.type === 'SCALAR' ? 1 : Number(a.type.slice(-1));
    const stride = v.byteStride || size * k;
    const base = a.byteOffset || 0;
    const scale = a.normalized ? 1 / ({ 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 }[a.componentType]) : 1;
    const res = new Float32Array(a.count * k);
    for (let i = 0; i < a.count; i++)
      for (let j = 0; j < k; j++)
        res[i * k + j] = view[read](base + i * stride + j * size, true) * scale;
    arrays.set(id, res);
    return res;
  }

  let layerMeshes = 0, layerTris = 0;

  function emitNode(meshDef, rot, scl, trn, nodeName) {
    const sx = scl[0], sy = scl[1], sz = scl[2];
    const tx = trn[0], ty = trn[1], tz = trn[2];
    let min = [1e6, 1e6, 1e6], max = [-1e6, -1e6, -1e6];

    // Pre-pass: exact node world bounding box so architectural procedural trim & roofs fit 1:1
    for (const p of meshDef.primitives) {
      if (p.attributes.POSITION === undefined || p.indices === undefined) continue;
      const pos = getArray(p.attributes.POSITION);
      const idx = getArray(p.indices);
      for (let i = 0; i < idx.length; i++) {
        const a = idx[i] * 3;
        const rp = rotateVec(rot, pos[a] * sx, pos[a + 1] * sy, pos[a + 2] * sz);
        const vx = rp[0] + tx, vy = rp[1] + ty, vz = -rp[2] - tz;
        if (Number.isFinite(vx)) { if (vx < min[0]) min[0] = vx; if (vx > max[0]) max[0] = vx; }
        if (Number.isFinite(vy)) { if (vy < min[1]) min[1] = vy; if (vy > max[1]) max[1] = vy; }
        if (Number.isFinite(vz)) { if (vz < min[2]) min[2] = vz; if (vz > max[2]) max[2] = vz; }
      }
    }
    if (max[0] < MIN_X || min[0] > MAX_X || min[2] > MAX_Z || max[2] < MIN_Z) return;
    if (nodeName === '北界 · 生活区围栏') return;
    const isContinuousEarthBase = nodeName === '城区地表 | 连续街底';
    const isSpanningLayer = name === 'ground' || name === 'street' || name === 'roads' || name === 'plants' || name === 'canopy' || name === 'trees';
    if (!isSpanningLayer && inRemovedFamilyZone(0.5 * (min[0] + max[0]), 0.5 * (min[2] + max[2]))) return;

    const parts = [];
    if (REPLACED_DINING_NODES.has(nodeName)) {
      const customPart = buildReplacedDiningNode(nodeName);
      if (customPart) parts.push(customPart);
    } else {
    for (const p of meshDef.primitives) {
      if (p.attributes.POSITION === undefined || p.attributes.NORMAL === undefined || p.indices === undefined) continue;
      const pos = getArray(p.attributes.POSITION);
      const nor = getArray(p.attributes.NORMAL);
      const idx = getArray(p.indices);
      const m = d.materials ? d.materials[p.material] : null;
      const mName = m ? (m.name || '') : '';
      const pbr = (m && m.pbrMetallicRoughness) ? m.pbrMetallicRoughness : {};
      const baseCol = pbr.baseColorFactor || [0.7, 0.7, 0.7];
      const tag = materialTag(m, name, nodeName);
      const rgb = [0, 1, 2].map(ci => Math.round(255 * Math.pow(Math.min(1, Math.max(0, baseCol[ci])), 1 / 2.2)));

      const ids = new Map();
      const verts = Buffer.allocUnsafe(Math.min(idx.length, pos.length / 3) * 28);
      const inds = Buffer.allocUnsafe(idx.length * 4);
      let keptTris = 0;
      const boxPropClip = (nodeName === '沿路 | 弯管路灯' || nodeName === '连续树箅 • 浅土与井盖') && (idx.length % 36 === 0);
      let skipBoxUntil = -1;
      for (let i = 0; i < idx.length; i += 3) {
        if (boxPropClip && i % 36 === 0) {
          let sxSum = 0, szSum = 0;
          for (let bi = i; bi < i + 36; bi++) {
            const vid = idx[bi];
            const bp = rotateVec(rot, pos[vid * 3] * sx, pos[vid * 3 + 1] * sy, pos[vid * 3 + 2] * sz);
            sxSum += bp[0] + tx;
            szSum += -bp[2] - tz;
          }
          if (inRemovedFamilyZone(sxSum / 36, szSum / 36)) skipBoxUntil = i + 36;
        }
        if (i < skipBoxUntil) continue;
        const id0 = idx[i], id1 = idx[i + 1], id2 = idx[i + 2];
        if (!isContinuousEarthBase && !boxPropClip) {
          const p0 = rotateVec(rot, pos[id0 * 3] * sx, pos[id0 * 3 + 1] * sy, pos[id0 * 3 + 2] * sz);
          const p1 = rotateVec(rot, pos[id1 * 3] * sx, pos[id1 * 3 + 1] * sy, pos[id1 * 3 + 2] * sz);
          const p2 = rotateVec(rot, pos[id2 * 3] * sx, pos[id2 * 3 + 1] * sy, pos[id2 * 3 + 2] * sz);
          const x0 = p0[0] + tx, z0 = -p0[2] - tz;
          const x1 = p1[0] + tx, z1 = -p1[2] - tz;
          const x2 = p2[0] + tx, z2 = -p2[2] - tz;
          const tcx = (x0 + x1 + x2) / 3, tcz = (z0 + z1 + z2) / 3;
          // Reject any spanning ground/street/road triangle that pokes a long spike > 1.5m into deleted 家属区!
          if (inRemovedFamilyZone(tcx, tcz)) continue;
          if (isSpanningLayer && (
              inRemovedFamilyZone(x0, z0 - 1.2) ||
              inRemovedFamilyZone(x1, z1 - 1.2) ||
              inRemovedFamilyZone(x2, z2 - 1.2)
          )) continue;
        }
        const rawIds = [id0, id1, id2];
        for (let k = 0; k < 3; k++) {
          const id = rawIds[k];
          let o = ids.get(id);
          if (o === undefined) {
            o = ids.size;
            ids.set(id, o);
            const a = id * 3;
            const rp = rotateVec(rot, pos[a] * sx, pos[a + 1] * sy, pos[a + 2] * sz);
            const rn = rotateVec(rot, nor[a] / (sx || 1), nor[a + 1] / (sy || 1), nor[a + 2] / (sz || 1));
            const l = Math.hypot(rn[0], rn[1], rn[2]) || 1;
            const V = [rp[0] + tx, rp[1] + ty, -rp[2] - tz, rn[0] / l, rn[1] / l, -rn[2] / l];
            for (let j = 0; j < 6; j++) {
              const val = Number.isFinite(V[j]) ? V[j] : 0;
              verts.writeFloatLE(val, o * 28 + j * 4);
            }
            const rgba = calibrateVertexRGBA(rgb, tag, mName, name, nodeName, V[0], V[1], V[2], V[4], min, max);
            verts.writeUInt32LE(rgba, o * 28 + 24);
          }
          inds.writeUInt32LE(o, (keptTris * 3 + (k === 0 ? 0 : k === 1 ? 2 : 1)) * 4);
        }
        keptTris++;
      }
      if (keptTris > 0) {
        parts.push([verts.slice(0, ids.size * 28), inds.slice(0, keptTris * 12)]);
      }
    }
    }
    if (parts.length === 0) return;

    // Append 3D architectural roofs, skylights, pergolas, moon gates & landmark enhancements in-place!
    appendNodeEnhancements(parts, name, nodeName, min, max);

    const count = parts.reduce((acc, pr) => acc + pr[0].length / 28, 0);
    const indices = parts.reduce((acc, pr) => acc + pr[1].length / 4, 0);
    if (!count || !indices) return;
    writeInt(count);
    writeInt(indices);
    totalMeshes++; layerMeshes++;
    totalVerts += count;
    totalTris += indices / 3; layerTris += indices / 3;
    for (const pr of parts) fs.writeSync(out, pr[0]);
    let offset = 0;
    for (const pr of parts) {
      const ind = pr[1];
      for (let i = 0; i < ind.length; i += 4) ind.writeUInt32LE(offset + ind.readUInt32LE(i), i);
      fs.writeSync(out, ind);
      offset += pr[0].length / 28;
    }
  }

  for (const n of (d.nodes || [])) {
    if (n.mesh === undefined) continue;
    const meshDef = d.meshes[n.mesh];
    const ext = n.extensions || {};
    const inst = ext.EXT_mesh_gpu_instancing;
    const nRot = n.rotation || [0, 0, 0, 1];
    const nScl = n.scale || [1, 1, 1];
    const nTrn = n.translation || [0, 0, 0];

    if (!inst) {
      emitNode(meshDef, nRot, nScl, nTrn, n.name || '');
    } else if (name === 'details' || name === 'life') {
      let protoTris = 0;
      for (const p of meshDef.primitives) if (p.indices !== undefined) protoTris += d.accessors[p.indices].count / 3;
      if (name === 'life' && protoTris > 1200) continue;
      const attrs = inst.attributes || {};
      const trns = attrs.TRANSLATION !== undefined ? getArray(attrs.TRANSLATION) : null;
      const rots = attrs.ROTATION !== undefined ? getArray(attrs.ROTATION) : null;
      const scls = attrs.SCALE !== undefined ? getArray(attrs.SCALE) : null;
      if (!trns) continue;
      const count = trns.length / 3;
      const batchParts = [];
      let bVerts = 0, bInds = 0;
      for (let ii = 0; ii < count; ii++) {
        const itx = trns[ii * 3], ity = trns[ii * 3 + 1], itz = trns[ii * 3 + 2];
        const wx = itx * nScl[0] + nTrn[0];
        const wz = -(itz * nScl[2] + nTrn[2]);
        if (wx < MIN_X + 20 || wx > MAX_X - 15 || wz < MIN_Z + 10 || wz > MAX_Z - 10) continue;
        if (inRemovedFamilyZone(wx, wz)) continue;
        const iRot = rots ? [rots[ii * 4], rots[ii * 4 + 1], rots[ii * 4 + 2], rots[ii * 4 + 3]] : [0, 0, 0, 1];
        const iScl = scls ? [scls[ii * 3] * nScl[0], scls[ii * 3 + 1] * nScl[1], scls[ii * 3 + 2] * nScl[2]] : nScl;
        const fRot = mulQuat(nRot, iRot);
        const fTrn = [wx, ity * nScl[1] + nTrn[1], itz * nScl[2] + nTrn[2]];

        for (const p of meshDef.primitives) {
          if (p.attributes.POSITION === undefined || p.attributes.NORMAL === undefined || p.indices === undefined) continue;
          const pos = getArray(p.attributes.POSITION);
          const nor = getArray(p.attributes.NORMAL);
          const idx = getArray(p.indices);
          const m = d.materials ? d.materials[p.material] : null;
          const pbr = (m && m.pbrMetallicRoughness) ? m.pbrMetallicRoughness : {};
          const baseCol = pbr.baseColorFactor || [0.7, 0.7, 0.7];
          const tag = materialTag(m, name, n.name || '');
          const rgb = [0, 1, 2].map(ci => Math.round(255 * Math.pow(Math.min(1, Math.max(0, baseCol[ci])), 1 / 2.2)));
          const rgba = ((rgb[0]) | (rgb[1] << 8) | (rgb[2] << 16) | (tag << 24)) >>> 0;

          const ids = new Map();
          const verts = Buffer.allocUnsafe(Math.min(idx.length, pos.length / 3) * 28);
          const inds = Buffer.allocUnsafe(idx.length * 4);
          for (let i = 0; i < idx.length; i++) {
            const id = idx[i];
            let o = ids.get(id);
            if (o === undefined) {
              o = ids.size;
              ids.set(id, o);
              const a = id * 3;
              const rp = rotateVec(fRot, pos[a] * iScl[0], pos[a + 1] * iScl[1], pos[a + 2] * iScl[2]);
              const rn = rotateVec(fRot, nor[a] / (iScl[0] || 1), nor[a + 1] / (iScl[1] || 1), nor[a + 2] / (iScl[2] || 1));
              const l = Math.hypot(rn[0], rn[1], rn[2]) || 1;
              const V = [rp[0] + fTrn[0], rp[1] + fTrn[1], -rp[2] - fTrn[2], rn[0] / l, rn[1] / l, -rn[2] / l];
              for (let j = 0; j < 6; j++) verts.writeFloatLE(Number.isFinite(V[j]) ? V[j] : 0, o * 28 + j * 4);
              verts.writeUInt32LE(rgba, o * 28 + 24);
            }
            inds.writeUInt32LE(o, (i + (i % 3 === 0 ? 0 : i % 3 === 1 ? 1 : -1)) * 4);
          }
          const vSlice = verts.slice(0, ids.size * 28);
          batchParts.push([vSlice, inds]);
          bVerts += ids.size;
          bInds += idx.length;
        }
        if (bVerts > 50000) {
          writeInt(bVerts); writeInt(bInds);
          totalMeshes++; layerMeshes++; totalVerts += bVerts; totalTris += bInds / 3; layerTris += bInds / 3;
          for (const pr of batchParts) fs.writeSync(out, pr[0]);
          let off = 0;
          for (const pr of batchParts) {
            const ind = pr[1];
            for (let i = 0; i < ind.length; i += 4) ind.writeUInt32LE(off + ind.readUInt32LE(i), i);
            fs.writeSync(out, ind);
            off += pr[0].length / 28;
          }
          batchParts.length = 0; bVerts = 0; bInds = 0;
        }
      }
      if (bVerts > 0 && bInds > 0) {
        writeInt(bVerts); writeInt(bInds);
        totalMeshes++; layerMeshes++; totalVerts += bVerts; totalTris += bInds / 3; layerTris += bInds / 3;
        for (const pr of batchParts) fs.writeSync(out, pr[0]);
        let off = 0;
        for (const pr of batchParts) {
          const ind = pr[1];
          for (let i = 0; i < ind.length; i += 4) ind.writeUInt32LE(off + ind.readUInt32LE(i), i);
          fs.writeSync(out, ind);
          off += pr[0].length / 28;
        }
      }
    }
  }
  console.log(name.padEnd(10), 'meshes=' + String(layerMeshes).padStart(4), 'tris=' + String(Math.round(layerTris)).padStart(8));
}

writeInt(0);
fs.closeSync(out);
console.log('TOTAL:', 'meshes=' + totalMeshes, 'verts=' + totalVerts, 'tris=' + Math.round(totalTris));
})().catch(e => { console.error(e); process.exit(1); });
