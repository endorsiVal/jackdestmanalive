import assert from 'node:assert/strict';
import {
  DEFAULT_PROFILE,
  computeGeometry,
  buildRecommendations,
  evaluateContactAtDepth,
  encodeProfileHash,
  decodeProfileHash,
  formatDim,
} from '../js/anatomy-engine.js';
import { getPositionDiagramSVG } from '../js/position-diagrams.js';
import { buildCenterline, sampleRadius } from '../js/model-renderer.js';

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
    console.log(`  ✓ ${name}`);
  } catch (err) {
    console.error(`  ✗ ${name}`);
    throw err;
  }
}

console.log('Running CockTrainer Engine & Geometry Test Suite...\n');

test('Default profile produces valid geometry, 11 ranked positions, and full playbook', () => {
  const report = buildRecommendations(DEFAULT_PROFILE);
  assert.equal(report.positions.length, 11);
  // Strictly sorted descending by matchScore
  for (let i = 1; i < report.positions.length; i++) {
    assert.ok(report.positions[i - 1].matchScore >= report.positions[i].matchScore);
  }
  assert.ok(report.playbook.stroke.length >= 2);
  assert.ok(report.playbook.pairing.length >= 3);
  assert.ok(report.playbook.comfort.length >= 2);
});

test('Upward curve boosts face-to-face anterior-wall alignment over rear-entry', () => {
  const up = buildRecommendations({ lengthIn: 5.8, girthIn: 4.8, curveAngle: 28, curveDirDeg: 0 });
  const pillow = up.positions.find((p) => p.id === 'pillow-missionary');
  const doggy = up.positions.find((p) => p.id === 'modified-doggy');
  const revCowgirl = up.positions.find((p) => p.id === 'reverse-cowgirl');

  assert.ok(pillow.matchScore > doggy.matchScore + 15, `Expected Pillow (${pillow.matchScore}) >> Doggy (${doggy.matchScore})`);
  assert.ok(pillow.matchScore > revCowgirl.matchScore + 20);

  const cPillow = evaluateContactAtDepth(up.geometry, 'pillow-missionary', 0.8);
  const cDoggy = evaluateContactAtDepth(up.geometry, 'modified-doggy', 0.8);
  assert.ok(cPillow.zones.gSpot > cDoggy.zones.gSpot, 'Upward curve should engage G-spot higher in Pillow Missionary than Doggy');
});

test('Downward curve flips preference to rear-entry & reverse cowgirl for anterior wall', () => {
  const down = buildRecommendations({ lengthIn: 5.8, girthIn: 4.8, curveAngle: 28, curveDirDeg: 180 });
  const doggy = down.positions.find((p) => p.id === 'modified-doggy');
  const prone = down.positions.find((p) => p.id === 'prone-bone');
  const revCowgirl = down.positions.find((p) => p.id === 'reverse-cowgirl');
  const pillow = down.positions.find((p) => p.id === 'pillow-missionary');

  assert.ok(doggy.matchScore > pillow.matchScore + 15, `Expected Doggy (${doggy.matchScore}) >> Pillow (${pillow.matchScore})`);
  assert.ok(prone.matchScore > pillow.matchScore + 10);
  assert.ok(revCowgirl.matchScore > pillow.matchScore + 10);

  const cDoggy = evaluateContactAtDepth(down.geometry, 'modified-doggy', 0.8);
  const cPillow = evaluateContactAtDepth(down.geometry, 'pillow-missionary', 0.8);
  assert.ok(cDoggy.zones.gSpot > cPillow.zones.gSpot, 'Downward curve should engage G-spot higher in Modified Doggy than Pillow Missionary');
});

test('Left and right lateral curves elevate Side-Entry Scissor with accurate mirror instructions', () => {
  const leftReport = buildRecommendations({ lengthIn: 5.8, girthIn: 4.7, curveAngle: 26, curveDirDeg: 270 });
  const rightReport = buildRecommendations({ lengthIn: 5.8, girthIn: 4.7, curveAngle: 26, curveDirDeg: 90 });

  const leftSide = leftReport.positions.find((p) => p.id === 'side-entry-scissor');
  const rightSide = rightReport.positions.find((p) => p.id === 'side-entry-scissor');

  assert.ok(leftSide.matchScore >= 85, `Expected high Side-Entry match for left curve, got ${leftSide.matchScore}`);
  assert.ok(rightSide.matchScore >= 85, `Expected high Side-Entry match for right curve, got ${rightSide.matchScore}`);

  // Pure 3D check: Left curve -> lie on RIGHT side so left faces ceiling (her anterior wall)!
  assert.match(leftSide.whyItFits, /right side/i);
  // Right curve -> lie on LEFT side so right faces ceiling (her anterior wall)!
  assert.match(rightSide.whyItFits, /left side/i);
});

test('Compact length highlights flush clitoral positions and high cervix safety', () => {
  const compact = buildRecommendations({ lengthIn: 3.8, girthIn: 4.6, curveAngle: 5, curveDirDeg: 0 });
  assert.ok(compact.metrics.cervixSafety >= 90);
  assert.ok(compact.metrics.clitoralEase >= 80);

  const top3Ids = compact.positions.slice(0, 3).map((p) => p.id);
  assert.ok(top3Ids.includes('cat'), `Expected CAT in top 3 for compact length, got ${top3Ids}`);
  assert.match(compact.playbook.stroke[0].label, /Full-Hilt/i);
});

test('Extra-long length flags cervix safety margin and elevates partner-controlled depth', () => {
  const xlong = buildRecommendations({ lengthIn: 8.2, girthIn: 5.0, curveAngle: 5, curveDirDeg: 0 });
  assert.ok(xlong.metrics.cervixSafety < 55, `Expected low cervix safety margin for 8.2", got ${xlong.metrics.cervixSafety}`);

  const top3Ids = xlong.positions.slice(0, 3).map((p) => p.id);
  assert.ok(
    top3Ids.includes('cowgirl-forward') && top3Ids.includes('spooning'),
    `Expected cowgirl-forward and spooning in top 3 for 8.2", got ${top3Ids}`
  );
  assert.match(xlong.playbook.comfort[0].label, /Cervix Protection/i);

  // Full depth in Missionary should trigger cervix watch warning
  const deepContact = evaluateContactAtDepth(xlong.geometry, 'pillow-missionary', 0.95);
  assert.ok(deepContact.zones.cervixRisk >= 35, `Expected cervix risk >= 35 at full depth, got ${deepContact.zones.cervixRisk}`);
});

test('Thick girth vs slender girth trigger distinct mechanical guidance', () => {
  const thick = buildRecommendations({ lengthIn: 5.6, girthIn: 6.1, curveAngle: 0, curveDirDeg: 0 });
  const slender = buildRecommendations({ lengthIn: 5.6, girthIn: 3.7, curveAngle: 0, curveDirDeg: 0 });

  assert.ok(thick.metrics.outerFullness > slender.metrics.outerFullness + 35);
  assert.ok(thick.playbook.comfort.some((item) => /Acclimation/i.test(item.label)));
  assert.ok(slender.playbook.comfort.some((item) => /Snugness/i.test(item.label)));

  const slenderProne = slender.positions.find((p) => p.id === 'prone-bone');
  const thickProne = thick.positions.find((p) => p.id === 'prone-bone');
  assert.ok(slenderProne.matchScore > thickProne.matchScore + 10);
});

test('URL hash serialization round-trips accurately and handles invalid input safely', () => {
  const input = {
    lengthIn: 6.4,
    girthIn: 5.2,
    curveAngle: 22,
    curveDirDeg: 270,
    taper: 'flared',
    exitAngle: 'high',
    goal: 'clitoral-gspot',
    unit: 'cm',
  };
  const hash = encodeProfileHash(input);
  const decoded = decodeProfileHash(hash);
  assert.deepEqual(decoded, input);

  assert.equal(decodeProfileHash(''), null);
  assert.equal(decodeProfileHash('#unrelated=1'), null);

  // Unit formatting check
  assert.equal(formatDim(5.0, 'in', 1), '5.0"');
  assert.equal(formatDim(5.0, 'cm', 1), '12.7 cm');
});

test('3D centerline builder and radius sampler produce finite geometry across all shapes', () => {
  const tapers = ['balanced', 'flared', 'base-heavy', 'tapered'];
  const exits = ['high', 'level', 'low'];
  const dirs = [0, 45, 90, 135, 180, 225, 270, 315];

  for (const taper of tapers) {
    for (const exitAngle of exits) {
      for (const curveDirDeg of dirs) {
        const g = computeGeometry({ lengthIn: 6.0, girthIn: 4.8, curveAngle: 30, curveDirDeg, taper, exitAngle });
        const frames = buildCenterline(g, 24);
        assert.equal(frames.length, 25);
        for (const f of frames) {
          assert.ok(f.pos.every(Number.isFinite));
          assert.ok(f.T.every(Number.isFinite));
          assert.ok(Number.isFinite(f.r) && f.r > 0);
        }
        // Tip radius closes smoothly near 0 while mid-shaft radius is close to base radius
        const midR = sampleRadius(0.5, g.radiusIn, taper);
        const tipR = sampleRadius(1.0, g.radiusIn, taper);
        assert.ok(midR > tipR * 5);
      }
    }
  }
});

test('Exhaustive 320-profile sweep produces clean outputs and valid SVG diagrams for every position', () => {
  const lengths = [3.0, 4.5, 5.5, 7.0, 9.5];
  const girths = [3.2, 4.7, 5.5, 6.8];
  const angles = [0, 15, 35, 45];
  const dirs = [0, 90, 180, 270];

  let count = 0;
  for (const lengthIn of lengths) {
    for (const girthIn of girths) {
      for (const curveAngle of angles) {
        for (const curveDirDeg of dirs) {
          const rep = buildRecommendations({ lengthIn, girthIn, curveAngle, curveDirDeg });
          count++;
          assert.ok(rep.summary.badge.length > 5);
          assert.ok(rep.summary.superpower.length > 20);
          assert.ok(rep.summary.focusNote.length > 20);
          for (const v of Object.values(rep.metrics)) {
            assert.ok(Number.isFinite(v) && v >= 0 && v <= 100);
          }
          for (const pos of rep.positions) {
            assert.ok(pos.matchScore >= 0 && pos.matchScore <= 100);
            assert.ok(pos.whyItFits.length > 20);
            assert.ok(pos.adjustments.length >= 2);
            const svg = getPositionDiagramSVG(pos.id);
            assert.ok(svg.includes('<svg') && svg.includes('</svg>'));
          }
        }
      }
    }
  }
  assert.equal(count, 320);
});

console.log(`\nAll ${passed} tests passed!`);
