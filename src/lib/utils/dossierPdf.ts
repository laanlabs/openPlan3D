/** Multi-page architectural project dossier PDF generator (Cover, Presentation Sheet, Phases/Openings, Budget). */

import jsPDF from 'jspdf';
import { languageTag, translate, type Locale } from '$lib/i18n';
import type { Project } from '$lib/models/types';
import { computeAreasAndQuantities } from './agentHighLevelOps';
import { computeProjectBudget, formatMoney, type BudgetRates } from './budgetEngine';
import { renderPresentationSheet } from './presentationPlanRenderer';
import type { PresentationOptions } from './presentationStyles';
import { computeRenovationSummary } from './renovationPhase';
import { buildShoppingList } from './shoppingList';

export interface DossierOptions {
  presentation: PresentationOptions;
  rates: BudgetRates;
  includeBudget: boolean;
  includePhases: boolean;
}

function drawAccentHeader(pdf: jsPDF, title: string, subtitle: string, pageW: number): void {
  pdf.setFillColor(24, 34, 48);
  pdf.rect(0, 0, pageW, 24, 'F');
  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(14);
  pdf.text(title, 16, 12);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(9);
  pdf.setTextColor(200, 212, 226);
  pdf.text(subtitle, 16, 19);
  pdf.setTextColor(30, 41, 59);
}

/** Generate a multi-page architectural PDF dossier. Returns the jsPDF instance. */
export function generateProjectDossierPdf(
  project: Project,
  options: DossierOptions,
  language: Locale = 'en',
  aiArtworkImage?: HTMLImageElement | null,
): jsPDF {
  const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'landscape' });
  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();
  const quantities = computeAreasAndQuantities(project, { mode: 'centerline' });
  const phases = computeRenovationSummary(project);
  const budget = computeProjectBudget(project, options.rates, 'centerline', language);
  const today = new Date().toLocaleDateString(languageTag(language));

  // === Page 1: Cover ===
  pdf.setFillColor(24, 34, 48);
  pdf.rect(0, 0, pageW, 76, 'F');
  pdf.setFillColor(141, 103, 82);
  pdf.rect(0, 76, pageW, 3, 'F');

  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(28);
  pdf.text((options.presentation.title || project.name || 'OpenPlan3D Project').toUpperCase(), 20, 38);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(13);
  pdf.setTextColor(210, 220, 232);
  if (options.presentation.subtitle.trim()) pdf.text(options.presentation.subtitle.trim(), 20, 50);
  pdf.setFontSize(10);
  pdf.text([options.presentation.coordinates.trim(), today].filter(Boolean).join('  ·  '), 20, 62);

  // KPI cards
  const cards = [
    { label: 'USABLE AREA', value: `${quantities.totals.usableAreaM2.toFixed(2)} m²` },
    { label: 'ROOMS', value: String(project.floors.reduce((s, f) => s + f.rooms.length, 0)) },
    { label: 'OPENINGS', value: `${quantities.totals.doorCount} D / ${quantities.totals.windowCount} W` },
    { label: options.includeBudget ? 'EST. BUDGET (INCL. TAX)' : 'WALL RUN', value: options.includeBudget ? formatMoney(budget.grandTotal, budget.currency) : `${quantities.totals.wallLengthM.toFixed(1)} m` },
  ];
  const cardW = (pageW - 40 - 18) / 4;
  cards.forEach((card, idx) => {
    const cx = 20 + idx * (cardW + 6);
    pdf.setFillColor(248, 250, 252);
    pdf.setDrawColor(203, 213, 225);
    pdf.roundedRect(cx, 100, cardW, 34, 3, 3, 'FD');
    pdf.setTextColor(100, 116, 139);
    pdf.setFontSize(8);
    pdf.setFont('helvetica', 'bold');
    pdf.text(card.label, cx + 6, 112);
    pdf.setTextColor(15, 23, 42);
    pdf.setFontSize(14);
    pdf.text(card.value, cx + 6, 125);
  });

  pdf.setTextColor(100, 116, 139);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(9);
  pdf.text('Generated with OpenPlan3D-Pro — Architectural Presentation, Renovation & BIM Dossier', 20, pageH - 14);

  // === Page 2: Illustrated Architectural Sheet (when canvas is available in browser) ===
  if (typeof document !== 'undefined') {
    const sheetCanvas = document.createElement('canvas');
    const rendered = renderPresentationSheet(
      sheetCanvas,
      project,
      { ...options.presentation, orientation: 'landscape' },
      language,
      aiArtworkImage,
    );
    if (rendered) {
      pdf.addPage('a4', 'landscape');
      pdf.addImage(sheetCanvas.toDataURL('image/png'), 'PNG', 0, 0, pageW, pageH);
    }
  }

  // === Page 3: Rooms, Renovation Phases & Openings Schedule ===
  pdf.addPage('a4', 'landscape');
  drawAccentHeader(pdf, 'ROOMS, PHASES & OPENINGS SCHEDULE', `${project.name}  ·  ${today}`, pageW);
  let y = 34;

  if (options.includePhases) {
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(10);
    pdf.text('RENOVATION PHASES', 16, y);
    y += 6;
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(9);
    pdf.text(`Existing walls: ${phases.existingWallLengthM} m (${phases.existingWallAreaM2} m²)`, 16, y);
    pdf.text(`Demolition: ${phases.demolishWallLengthM} m (${phases.demolishWallAreaM2} m²) · ${phases.demolishDoors}D / ${phases.demolishWindows}W`, 105, y);
    pdf.text(`New build: ${phases.newWallLengthM} m (${phases.newWallAreaM2} m²) · ${phases.newDoors}D / ${phases.newWindows}W`, 200, y);
    y += 12;
  }

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(10);
  pdf.text('ROOMS SUMMARY', 16, y);
  y += 6;
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(9);
  for (const floor of quantities.floors) {
    for (const room of floor.rooms) {
      if (y > pageH - 22) { pdf.addPage('a4', 'landscape'); y = 20; }
      pdf.text(`${floor.name} — ${room.name}`, 16, y);
      pdf.text(`${room.areaM2.toFixed(2)} m²`, 120, y, { align: 'right' });
      y += 5.5;
    }
  }
  y += 8;

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(10);
  pdf.text('OPENINGS SCHEDULE (DOORS & WINDOWS)', 16, y);
  y += 6;
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8.5);
  for (const floor of quantities.floors) {
    for (const door of floor.doors.items) {
      if (y > pageH - 18) { pdf.addPage('a4', 'landscape'); y = 20; }
      pdf.text(`[DOOR] ${floor.name} · ${door.id} (${door.type})`, 16, y);
      pdf.text(`${door.widthCm} × ${door.heightCm} cm`, 155, y, { align: 'right' });
      y += 5;
    }
    for (const win of floor.windows.items) {
      if (y > pageH - 18) { pdf.addPage('a4', 'landscape'); y = 20; }
      pdf.text(`[WINDOW] ${floor.name} · ${win.id} (${win.type})`, 16, y);
      pdf.text(`${win.widthCm} × ${win.heightCm} cm (sill ${win.sillHeightCm} cm)`, 155, y, { align: 'right' });
      y += 5;
    }
  }

  // === Page 4: Itemized Budget ===
  if (options.includeBudget) {
    pdf.addPage('a4', 'landscape');
    drawAccentHeader(pdf, 'ITEMIZED RENOVATION BUDGET', `${project.name}  ·  Currency: ${budget.currency}  ·  Tax: ${budget.taxPct}%`, pageW);
    let by = 34;

    pdf.setFillColor(241, 245, 249);
    pdf.rect(16, by - 5, pageW - 32, 8, 'F');
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(8.5);
    pdf.text(translate(language, 'budget.colCode').toUpperCase(), 18, by);
    pdf.text(translate(language, 'budget.colItem').toUpperCase(), 38, by);
    pdf.text(translate(language, 'budget.colUnit').toUpperCase(), 175, by);
    pdf.text(translate(language, 'budget.colQty').toUpperCase(), 202, by, { align: 'right' });
    pdf.text(translate(language, 'budget.colUnitPrice').toUpperCase(), 238, by, { align: 'right' });
    pdf.text(translate(language, 'budget.colSubtotal').toUpperCase(), pageW - 18, by, { align: 'right' });
    by += 8;

    pdf.setFont('helvetica', 'normal');
    for (const item of budget.items) {
      if (by > pageH - 30) { pdf.addPage('a4', 'landscape'); by = 22; }
      pdf.text(item.code, 18, by);
      pdf.text(item.description.slice(0, 72), 38, by);
      pdf.text(item.unit, 175, by);
      pdf.text(item.quantity.toFixed(2), 202, by, { align: 'right' });
      pdf.text(formatMoney(item.unitPrice, budget.currency), 238, by, { align: 'right' });
      pdf.text(formatMoney(item.subtotal, budget.currency), pageW - 18, by, { align: 'right' });
      by += 6;
    }

    by += 4;
    pdf.setDrawColor(148, 163, 184);
    pdf.line(180, by, pageW - 16, by);
    by += 7;
    pdf.setFontSize(9.5);
    pdf.text(`${translate(language, 'budget.net')}:`, 215, by);
    pdf.text(formatMoney(budget.netTotal, budget.currency), pageW - 18, by, { align: 'right' });
    by += 6;
    pdf.text(`${translate(language, 'budget.tax', { pct: budget.taxPct })}:`, 215, by);
    pdf.text(formatMoney(budget.taxAmount, budget.currency), pageW - 18, by, { align: 'right' });
    by += 7;
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(11);
    pdf.text(`${translate(language, 'budget.total')}:`, 215, by);
    pdf.text(formatMoney(budget.grandTotal, budget.currency), pageW - 18, by, { align: 'right' });

    // === Page 5: Shopping List & Room Subtotals (when priced/linked furniture exists) ===
    const shopping = buildShoppingList(project, { includeOpenings: false });
    if (shopping.totalItems > 0 && (shopping.pricedItems > 0 || shopping.linkedItems > 0)) {
      pdf.addPage('a4', 'landscape');
      drawAccentHeader(
        pdf,
        'SHOPPING LIST & ROOM SUBTOTALS',
        `${project.name}  ·  ${shopping.pricedItems}/${shopping.totalItems} priced  ·  ${shopping.linkedItems} linked`,
        pageW,
      );
      let sy = 34;
      for (const group of shopping.groups) {
        if (sy > pageH - 28) { pdf.addPage('a4', 'landscape'); sy = 22; }
        pdf.setFillColor(241, 245, 249);
        pdf.rect(16, sy - 4.5, pageW - 32, 7.5, 'F');
        pdf.setFont('helvetica', 'bold');
        pdf.setFontSize(9);
        pdf.text(`${group.roomName} (${group.floorName})`, 18, sy);
        pdf.text(`Subtotal: ${formatMoney(group.subtotal, budget.currency)}`, pageW - 18, sy, { align: 'right' });
        sy += 7;
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(8.2);
        for (const item of group.items) {
          if (sy > pageH - 20) { pdf.addPage('a4', 'landscape'); sy = 22; }
          pdf.text(item.name.slice(0, 44), 20, sy);
          pdf.text(item.dimensionsLabel, 118, sy);
          pdf.text(item.linkHost ?? '—', 165, sy);
          pdf.text(item.price !== null ? formatMoney(item.price, budget.currency) : '—', pageW - 18, sy, { align: 'right' });
          sy += 5.5;
        }
        sy += 4;
      }
      pdf.setDrawColor(148, 163, 184);
      pdf.line(180, sy, pageW - 16, sy);
      sy += 7;
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(10.5);
      pdf.text('FURNITURE TOTAL:', 205, sy);
      pdf.text(formatMoney(shopping.grandTotal, budget.currency), pageW - 18, sy, { align: 'right' });
    }
  }

  return pdf;
}

export function downloadProjectDossierPdf(
  project: Project,
  options: DossierOptions,
  language: Locale = 'en',
  aiArtworkImage?: HTMLImageElement | null,
): void {
  const pdf = generateProjectDossierPdf(project, options, language, aiArtworkImage);
  const safe = (project.name || 'floorplan').replace(/[^\p{L}\p{N}_-]+/gu, '-').replace(/^-+|-+$/g, '') || 'floorplan';
  pdf.save(`${safe}-dossier.pdf`);
}
