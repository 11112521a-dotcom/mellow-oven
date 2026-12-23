import { RecipeCostBreakdown, ScaledRecipeBreakdown } from './costingEngine';
import { CostRecipe } from './costingTypes';

export type ProfitHealthStatus = 'loss' | 'no_price' | 'thin' | 'healthy' | 'high';

export interface ProfitHealthInfo {
    status: ProfitHealthStatus;
    label: string;
    hint: string;
}

export interface UnitPriceComposition {
    mode: 'normal' | 'loss' | 'no_price';
    ingredientCostPerUnit: number;
    overheadCostPerUnit: number;
    ingredientPct: number;
    overheadPct: number;
    profitPct: number;
    lossPerUnit: number;
}

export interface TopDriverSegment {
    id: string;
    name: string;
    lineCost: number;
    sharePercent: number;
    isOther: boolean;
    otherCount?: number;
}

/**
 * Formats scaled ingredient quantities cleanly for kitchen weighing
 * (no noisy trailing zeros, readable comma grouping for large numbers).
 */
export function formatScaledQty(qty: number): string {
    if (!Number.isFinite(qty) || qty <= 0) return '0';
    if (Math.abs(qty - Math.round(qty)) < 1e-6) {
        return Math.round(qty).toLocaleString('en-US');
    }
    const maxFractionDigits = qty < 1 ? 3 : 2;
    return Number(qty.toFixed(maxFractionDigits)).toLocaleString('en-US', {
        minimumFractionDigits: 0,
        maximumFractionDigits: maxFractionDigits
    });
}

/**
 * Formats scale factor as a compact multiplier badge, e.g. "×1", "×0.5", "×2.5".
 */
export function formatScaleMultiplier(factor: number): string {
    if (!Number.isFinite(factor) || factor <= 0) return '×1';
    if (factor < 0.01) {
        const fine = Number(factor.toFixed(4));
        return fine > 0 ? `×${fine.toString()}` : '<×0.0001';
    }
    const rounded = Number(factor.toFixed(2));
    return `×${rounded.toString()}`;
}

/**
 * Formats unit cost cleanly, preserving extra precision for small per-gram/ml costs.
 */
export function formatUnitCost(unitCost: number): string {
    if (!Number.isFinite(unitCost) || unitCost <= 0) return '0.00';
    if (unitCost >= 1) {
        return unitCost.toLocaleString('en-US', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        });
    }
    const fourDecimals = unitCost.toFixed(4);
    // Trim trailing zeros past 2 decimals so 0.0500 -> 0.05, 0.0025 -> 0.0025
    const trimmed = fourDecimals.replace(/0+$/, '');
    const dotIdx = trimmed.indexOf('.');
    if (dotIdx === -1) return `${trimmed}.00`;
    const fracLen = trimmed.length - dotIdx - 1;
    return fracLen < 2 ? unitCost.toFixed(2) : trimmed;
}

/**
 * Formats Thai Baht amount with thousands separators and 2 decimals.
 */
export function formatBaht(amount: number): string {
    if (!Number.isFinite(amount)) return '0.00';
    return amount.toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
}

/**
 * Evaluates recipe profitability health for immediate visual scanning.
 */
export function getProfitHealth(breakdown: RecipeCostBreakdown): ProfitHealthInfo {
    if (!Number.isFinite(breakdown.activePrice) || breakdown.activePrice <= 0) {
        return {
            status: 'no_price',
            label: 'ยังไม่ตั้งราคาขาย',
            hint: 'กำหนด % กำไรเป้าหมาย หรือใส่ราคาขายเพื่อวิเคราะห์กำไร'
        };
    }

    if (breakdown.profitPerUnit < 0) {
        return {
            status: 'loss',
            label: 'ขาดทุน',
            hint: 'ราคาขายต่ำกว่าต้นทุนต่อหน่วย ควรปรับราคาขายหรือลดต้นทุน'
        };
    }

    if (Math.abs(breakdown.profitPerUnit) < 0.005) {
        return {
            status: 'thin',
            label: 'เท่าทุน (กำไร 0%)',
            hint: 'ราคาขายเท่ากับต้นทุนพอดี ควรปรับราคาขายเพิ่มเพื่อครอบคลุมความเสี่ยง'
        };
    }

    if (breakdown.grossMarginPercent < 30) {
        return {
            status: 'thin',
            label: 'กำไรค่อนข้างบาง',
            hint: 'เผื่อความเสี่ยงวัตถุดิบขึ้นราคาหรือค่าใช้จ่ายแฝงเพิ่มเติม'
        };
    }

    if (breakdown.grossMarginPercent < 55) {
        return {
            status: 'healthy',
            label: 'กำไรเหมาะสม',
            hint: 'อยู่ในเกณฑ์มาตรฐานที่เหมาะสมสำหรับร้านเบเกอรี่'
        };
    }

    return {
        status: 'high',
        label: 'กำไรดีมาก',
        hint: 'มีพื้นที่เพียงพอสำหรับจัดโปรโมชันหรือขายส่ง'
    };
}

/**
 * Splits a single selling unit into ingredient cost, overhead, and profit shares
 * for the visual unit-economics composition bar.
 */
export function computeUnitPriceComposition(
    breakdown: RecipeCostBreakdown,
    yieldQty: number
): UnitPriceComposition {
    const safeYield = Number.isFinite(yieldQty) && yieldQty > 0 ? yieldQty : 1;
    const ingredientCostPerUnit = breakdown.ingredientCost / safeYield;
    const overheadCostPerUnit = breakdown.overheadCost / safeYield;

    if (!Number.isFinite(breakdown.activePrice) || breakdown.activePrice <= 0) {
        const totalCost = breakdown.costPerUnit;
        return {
            mode: 'no_price',
            ingredientCostPerUnit,
            overheadCostPerUnit,
            ingredientPct: totalCost > 0 ? (ingredientCostPerUnit / totalCost) * 100 : 0,
            overheadPct: totalCost > 0 ? (overheadCostPerUnit / totalCost) * 100 : 0,
            profitPct: 0,
            lossPerUnit: 0
        };
    }

    if (breakdown.profitPerUnit < 0) {
        const totalCost = Math.max(breakdown.costPerUnit, 0.0001);
        return {
            mode: 'loss',
            ingredientCostPerUnit,
            overheadCostPerUnit,
            ingredientPct: (ingredientCostPerUnit / totalCost) * 100,
            overheadPct: (overheadCostPerUnit / totalCost) * 100,
            profitPct: 0,
            lossPerUnit: Math.abs(breakdown.profitPerUnit)
        };
    }

    const price = breakdown.activePrice;
    const rawIngPct = (ingredientCostPerUnit / price) * 100;
    const rawOvhPct = (overheadCostPerUnit / price) * 100;
    const rawProfitPct = Math.max(0, 100 - rawIngPct - rawOvhPct);

    return {
        mode: 'normal',
        ingredientCostPerUnit,
        overheadCostPerUnit,
        ingredientPct: Math.min(Math.max(rawIngPct, 0), 100),
        overheadPct: Math.min(Math.max(rawOvhPct, 0), 100),
        profitPct: Math.min(Math.max(rawProfitPct, 0), 100),
        lossPerUnit: 0
    };
}

/**
 * Suggests up to 3 clean Thai menu prices (rounded to ฿5 / ฿10 increments)
 * strictly above costPerUnit so bakers can pick menu-ready prices in one click.
 */
export function suggestRoundedPrices(recommendedPrice: number, costPerUnit: number): number[] {
    const base = Math.max(
        Number.isFinite(recommendedPrice) ? recommendedPrice : 0,
        Number.isFinite(costPerUnit) ? costPerUnit : 0
    );
    if (base <= 0) return [];

    const step = base >= 200 ? 10 : 5;
    const first = Math.ceil(base / step) * step;
    const candidates = [
        first > costPerUnit ? first : first + step,
        first + step,
        first + step * 2
    ];

    const unique: number[] = [];
    for (const price of candidates) {
        if (price > costPerUnit && !unique.includes(price)) {
            unique.push(price);
        }
    }
    return unique.slice(0, 3);
}

/**
 * Builds top cost driver segments (top 5 + optional "อื่นๆ" remainder)
 * so the stacked visual bar accurately reflects 100% of ingredient cost.
 */
export function computeTopDriverSegments(breakdown: RecipeCostBreakdown): TopDriverSegment[] {
    const top = breakdown.topCostDrivers;
    if (top.length === 0) return [];

    const segments: TopDriverSegment[] = top.map((d) => ({
        id: d.id,
        name: d.name,
        lineCost: d.lineCost,
        sharePercent: d.sharePercent,
        isOther: false
    }));

    const topIds = new Set(top.map((d) => d.id));
    const remainingItems = breakdown.items.filter((item) => !topIds.has(item.id) && item.lineCost > 0);

    if (remainingItems.length > 0) {
        const otherCost = remainingItems.reduce((sum, item) => sum + item.lineCost, 0);
        const topShareSum = top.reduce((sum, item) => sum + item.sharePercent, 0);
        const otherShare = Math.max(0, 100 - topShareSum);
        if (otherShare > 0.05) {
            segments.push({
                id: '__other__',
                name: `อื่นๆ (${remainingItems.length} รายการ)`,
                lineCost: otherCost,
                sharePercent: otherShare,
                isOther: true,
                otherCount: remainingItems.length
            });
        }
    }

    return segments;
}

/**
 * Computes a sensible +/- step size for the Batch Scaler stepper based on base yield.
 */
export function getYieldStep(baseYield: number): number {
    if (!Number.isFinite(baseYield) || baseYield <= 0) return 1;
    if (baseYield >= 500) return 50;
    if (baseYield >= 100) return 10;
    if (baseYield >= 2) return 1;
    return 0.5;
}

/**
 * Steps a target yield up or down safely without ever dropping to 0 or negative.
 */
export function stepTargetYield(current: number, direction: 1 | -1, baseYield: number): number {
    const step = getYieldStep(baseYield);
    const safeCurrent = Number.isFinite(current) && current > 0 ? current : baseYield > 0 ? baseYield : 1;
    const next = Number((safeCurrent + direction * step).toFixed(2));
    const minVal = step >= 1 ? 1 : 0.1;
    return next >= minVal ? next : minVal;
}

/**
 * Escapes untrusted text for safe insertion into printable HTML documents.
 */
export function escapeHtml(raw: string): string {
    return raw
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

export type PrintableRecipeMode = 'cost' | 'prep';

export interface BuildPrintableRecipeOptions {
    mode?: PrintableRecipeMode;
    printedAt?: string;
}

/**
 * Builds an A4-ready printable HTML recipe sheet using the Warm Bakery Ledger palette.
 * Supports both 'cost' (full costing sheet) and 'prep' (kitchen weighing checklist without prices).
 * Avoids thermal-printer CSS overrides present in the global stylesheet.
 */
export function buildPrintableRecipeHtml(
    recipe: CostRecipe,
    categoryName: string | null,
    breakdown: RecipeCostBreakdown,
    scaled: ScaledRecipeBreakdown,
    options: BuildPrintableRecipeOptions = {}
): string {
    const mode: PrintableRecipeMode = options.mode === 'prep' ? 'prep' : 'cost';
    const isPrepMode = mode === 'prep';
    const printedAtText =
        options.printedAt ??
        new Date().toLocaleDateString('th-TH', {
            day: 'numeric',
            month: 'short',
            year: 'numeric'
        });

    const hasActivePrice = Number.isFinite(breakdown.activePrice) && breakdown.activePrice > 0;
    const batchRevenue = hasActivePrice ? breakdown.activePrice * scaled.targetYieldQty : 0;
    const batchProfit = hasActivePrice ? breakdown.profitPerUnit * scaled.targetYieldQty : 0;
    const isLoss = hasActivePrice && breakdown.profitPerUnit < 0;
    const isBreakEven = hasActivePrice && Math.abs(breakdown.profitPerUnit) < 0.005;
    const hasUnitMismatch = breakdown.items.some((item) => item.unitMismatch);

    const rowsHtml = scaled.scaledItems
        .map((item, idx) => {
            const warningBadges = [
                item.isMissing ? '<span class="warn-rose">ไม่พบในคลัง</span>' : '',
                item.hasCycle ? '<span class="warn-rose">สูตรวนซ้ำ</span>' : '',
                item.unitMismatch ? '<span class="warn-amber">หน่วยไม่ตรงกัน</span>' : ''
            ]
                .filter(Boolean)
                .join(' ');

            if (isPrepMode) {
                return `
            <tr>
                <td class="check-cell"><span class="checkbox"></span></td>
                <td class="num muted">${idx + 1}</td>
                <td>
                    ${item.isSubRecipe ? '<span class="tag">สูตรย่อย</span> ' : ''}
                    <strong>${escapeHtml(item.name)}</strong>
                    ${warningBadges ? ` ${warningBadges}` : ''}
                </td>
                <td class="num prep-qty">${escapeHtml(formatScaledQty(item.scaledQty))} ${escapeHtml(item.unit)}</td>
            </tr>`;
            }

            return `
            <tr>
                <td class="num muted">${idx + 1}</td>
                <td>
                    ${item.isSubRecipe ? '<span class="tag">สูตรย่อย</span> ' : ''}
                    <strong>${escapeHtml(item.name)}</strong>
                    ${warningBadges ? ` ${warningBadges}` : ''}
                </td>
                <td class="num strong">${escapeHtml(formatScaledQty(item.scaledQty))} ${escapeHtml(item.unit)}</td>
                <td class="num muted">฿${escapeHtml(formatUnitCost(item.unitCost))}/${escapeHtml(item.unit)}</td>
                <td class="num strong">฿${escapeHtml(formatBaht(item.scaledLineCost))}</td>
                <td class="num muted">${item.sharePercent.toFixed(1)}%</td>
            </tr>`;
        })
        .join('');

    const overheadLabel =
        recipe.overheadMode === 'percent'
            ? `${recipe.overheadValue}%`
            : `฿${formatBaht(recipe.overheadValue)}/สูตร`;

    const integrityWarningText = breakdown.hasCycleError
        ? 'ตรวจพบสูตรย่อยวนซ้ำในสูตรนี้ กรุณาแก้ไขสูตรเพื่อนำรายการที่วนซ้ำออก'
        : breakdown.hasMissingItems
          ? 'มีวัตถุดิบหรือสูตรย่อยบางรายการถูกลบออกจากคลัง ต้นทุนที่แสดงอาจต่ำกว่าความเป็นจริง'
          : hasUnitMismatch
            ? 'มีส่วนผสมบางรายการที่หน่วยตวงไม่สอดคล้องกับคลังวัตถุดิบ'
            : '';

    const integrityWarningHtml = integrityWarningText
        ? `<div class="alert">${escapeHtml(integrityWarningText)}</div>`
        : '';

    const noteHtml = recipe.note?.trim()
        ? `
        <section class="note">
            <h3>หมายเหตุ / วิธีทำ</h3>
            <p>${escapeHtml(recipe.note.trim())}</p>
        </section>`
        : '';

    const profitClass = !hasActivePrice
        ? 'muted'
        : isLoss
          ? 'rose'
          : isBreakEven
            ? 'amber'
            : 'emerald';

    const unitProfitText = !hasActivePrice
        ? '—'
        : isBreakEven
          ? '฿0.00'
          : `${isLoss ? '-' : '+'}฿${formatBaht(Math.abs(breakdown.profitPerUnit))}`;

    const batchProfitText = !hasActivePrice
        ? '—'
        : isBreakEven
          ? '฿0.00'
          : `${batchProfit < 0 ? '-' : '+'}฿${formatBaht(Math.abs(batchProfit))}`;

    return `<!DOCTYPE html>
<html lang="th">
<head>
<meta charset="UTF-8" />
<title>ใบสูตร — ${escapeHtml(recipe.name)}</title>
<link href="https://fonts.googleapis.com/css2?family=Prompt:wght@400;600;700&display=swap" rel="stylesheet">
<style>
  @page { size: A4; margin: 14mm; }
  * { box-sizing: border-box; }
  body {
    font-family: 'Prompt', system-ui, sans-serif;
    color: #2C1E16;
    background: #FFFFFF;
    margin: 0;
    padding: 0;
    font-size: 13px;
    line-height: 1.5;
    print-color-adjust: exact;
    -webkit-print-color-adjust: exact;
  }
  .header {
    border: 1px solid #E7DDD1;
    border-radius: 14px;
    padding: 16px 20px;
    background: #FFFBF5;
    margin-bottom: 16px;
  }
  .title-row { display: flex; align-items: baseline; flex-wrap: wrap; gap: 8px; }
  h1 { margin: 0; font-size: 22px; color: #2C1E16; }
  .pill {
    display: inline-block;
    padding: 2px 10px;
    border-radius: 999px;
    background: #F6EFE6;
    border: 1px solid #E7DDD1;
    color: #B45309;
    font-size: 11px;
    font-weight: 600;
  }
  .meta { color: #57534E; font-size: 12px; margin-top: 4px; }
  .alert {
    margin-top: 10px;
    padding: 8px 12px;
    border-radius: 10px;
    background: #FFF1F2;
    border: 1px solid #FECDD3;
    color: #BE123C;
    font-size: 11px;
    font-weight: 600;
  }
  .kpi-grid {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 10px;
    margin-top: 14px;
  }
  .kpi {
    background: #FFFFFF;
    border: 1px solid #E7DDD1;
    border-radius: 10px;
    padding: 10px 12px;
  }
  .kpi-label { font-size: 11px; color: #57534E; }
  .kpi-val { font-size: 17px; font-weight: 700; margin-top: 2px; font-variant-numeric: tabular-nums; }
  .amber { color: #B45309; }
  .emerald { color: #047857; }
  .rose { color: #BE123C; }
  table {
    width: 100%;
    border-collapse: collapse;
    border: 1px solid #E7DDD1;
    border-radius: 12px;
    overflow: hidden;
    font-variant-numeric: tabular-nums;
  }
  thead { background: #F6EFE6; }
  th, td { padding: 8px 10px; border-bottom: 1px solid #E7DDD1; text-align: left; }
  th { font-size: 12px; font-weight: 700; color: #2C1E16; }
  .num { text-align: right; white-space: nowrap; }
  .strong { font-weight: 700; }
  .muted { color: #57534E; }
  .tag {
    display: inline-block;
    padding: 1px 6px;
    border-radius: 4px;
    background: #FEF3C7;
    color: #78350F;
    font-size: 10px;
    font-weight: 700;
  }
  .warn-rose {
    display: inline-block;
    padding: 1px 6px;
    border-radius: 4px;
    background: #FFE4E6;
    color: #BE123C;
    font-size: 10px;
    font-weight: 700;
  }
  .warn-amber {
    display: inline-block;
    padding: 1px 6px;
    border-radius: 4px;
    background: #FEF3C7;
    color: #B45309;
    font-size: 10px;
    font-weight: 700;
  }
  tfoot tr.total { background: #F6EFE6; font-size: 14px; }
  .note {
    margin-top: 16px;
    border: 1px solid #E7DDD1;
    border-left: 4px solid #B45309;
    border-radius: 10px;
    padding: 12px 16px;
    background: #FFFBF5;
  }
  .note h3 { margin: 0 0 6px; font-size: 13px; }
  .note p { margin: 0; white-space: pre-wrap; color: #44403C; }
  .check-cell { width: 34px; text-align: center; }
  .checkbox {
    display: inline-block;
    width: 16px;
    height: 16px;
    border: 1.5px solid #B45309;
    border-radius: 4px;
    vertical-align: middle;
    background: #FFFFFF;
  }
  .prep-qty { font-size: 15px; font-weight: 700; color: #2C1E16; }
  .footer-meta {
    margin-top: 16px;
    display: flex;
    justify-content: space-between;
    font-size: 11px;
    color: #78716C;
    border-top: 1px dashed #E7DDD1;
    padding-top: 8px;
  }
</style>
</head>
<body>
  <div class="header">
    <div class="title-row">
      <h1>${escapeHtml(recipe.name)}</h1>
      ${categoryName ? `<span class="pill">${escapeHtml(categoryName)}</span>` : ''}
      ${recipe.isSubRecipe ? '<span class="pill">สูตรย่อย</span>' : ''}
      <span class="pill">${isPrepMode ? 'ใบชั่งตวงสำหรับครัว' : 'ใบต้นทุนสูตร'}</span>
    </div>
    <div class="meta">
      สูตรมาตรฐาน: ${escapeHtml(formatScaledQty(recipe.yieldQty))} ${escapeHtml(recipe.yieldUnit)} •
      กำลังผลิต: <strong>${escapeHtml(formatScaledQty(scaled.targetYieldQty))} ${escapeHtml(recipe.yieldUnit)}</strong>
      (${escapeHtml(formatScaleMultiplier(scaled.scaleFactor))}) •
      ส่วนผสม ${scaled.scaledItems.length} รายการ
    </div>
    ${integrityWarningHtml}
    ${
        isPrepMode
            ? ''
            : `<div class="kpi-grid">
      <div class="kpi">
        <div class="kpi-label">ต้นทุนต่อ 1 ${escapeHtml(recipe.yieldUnit)}</div>
        <div class="kpi-val amber">฿${escapeHtml(formatBaht(breakdown.costPerUnit))}</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">ราคาขายต่อ 1 ${escapeHtml(recipe.yieldUnit)}</div>
        <div class="kpi-val ${hasActivePrice ? '' : 'muted'}">${hasActivePrice ? `฿${escapeHtml(formatBaht(breakdown.activePrice))}` : 'ยังไม่ตั้งราคา'}</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">กำไรต่อ 1 ${escapeHtml(recipe.yieldUnit)}</div>
        <div class="kpi-val ${profitClass}">${escapeHtml(unitProfitText)}</div>
      </div>
      <div class="kpi">
        <div class="kpi-label">% กำไร (Margin)</div>
        <div class="kpi-val ${profitClass}">${hasActivePrice ? `${breakdown.grossMarginPercent.toFixed(1)}%` : '—'}</div>
      </div>
    </div>`
    }
  </div>

  ${
      isPrepMode
          ? `<table>
    <thead>
      <tr>
        <th class="check-cell">เช็ก</th>
        <th class="num" style="width:36px">#</th>
        <th>รายการวัตถุดิบ / ส่วนผสม</th>
        <th class="num">ปริมาณที่ต้องชั่งตวง</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml || '<tr><td colspan="4" style="text-align:center;color:#78716C;padding:18px;">ยังไม่มีส่วนผสมในสูตรนี้</td></tr>'}
    </tbody>
  </table>`
          : `<table>
    <thead>
      <tr>
        <th class="num" style="width:36px">#</th>
        <th>รายการส่วนผสม</th>
        <th class="num">จำนวนที่ใช้</th>
        <th class="num">ราคา/หน่วย</th>
        <th class="num">ต้นทุน (฿)</th>
        <th class="num">สัดส่วน</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml || '<tr><td colspan="6" style="text-align:center;color:#78716C;padding:18px;">ยังไม่มีส่วนผสมในสูตรนี้</td></tr>'}
    </tbody>
    <tfoot>
      <tr>
        <td colspan="4" class="num muted">รวมต้นทุนวัตถุดิบ (${escapeHtml(formatScaledQty(scaled.targetYieldQty))} ${escapeHtml(recipe.yieldUnit)})</td>
        <td class="num strong">฿${escapeHtml(formatBaht(scaled.scaledIngredientCost))}</td>
        <td class="num muted">${scaled.scaledIngredientCost > 0 ? '100%' : '—'}</td>
      </tr>
      <tr>
        <td colspan="4" class="num muted">ค่าแฝง / น้ำไฟ / บรรจุภัณฑ์ (${escapeHtml(overheadLabel)})</td>
        <td class="num strong">฿${escapeHtml(formatBaht(scaled.scaledOverheadCost))}</td>
        <td></td>
      </tr>
      <tr class="total">
        <td colspan="4" class="num strong">ต้นทุนรวมทั้งหมด</td>
        <td class="num strong amber">฿${escapeHtml(formatBaht(scaled.scaledTotalCost))}</td>
        <td></td>
      </tr>
      <tr>
        <td colspan="4" class="num muted">ยอดขายรวมทั้งสูตร (${escapeHtml(formatScaledQty(scaled.targetYieldQty))} ${escapeHtml(recipe.yieldUnit)})</td>
        <td class="num strong ${hasActivePrice ? '' : 'muted'}">${hasActivePrice ? `฿${escapeHtml(formatBaht(batchRevenue))}` : '—'}</td>
        <td></td>
      </tr>
      <tr>
        <td colspan="4" class="num muted">กำไรรวมทั้งสูตร (${escapeHtml(formatScaledQty(scaled.targetYieldQty))} ${escapeHtml(recipe.yieldUnit)})</td>
        <td class="num strong ${profitClass}">${escapeHtml(batchProfitText)}</td>
        <td></td>
      </tr>
    </tfoot>
  </table>`
  }

  ${noteHtml}

  <div class="footer-meta">
    <span>Mellow Oven • ระบบคำนวณต้นทุนและใบสูตร</span>
    <span>พิมพ์เมื่อ ${escapeHtml(printedAtText)}</span>
  </div>
</body>
</html>`;
}
