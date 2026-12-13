import {
  AlignmentType,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from "docx";
import * as XLSX from "xlsx";
import {
  type QuotationExportInput,
  quotationAdvanceItems,
  quotationExportRows,
  quotationLineItems,
  getQuotationTemplate,
} from "./quotation";
import { calcQuotationPayable, formatInr } from "./utils";

export function buildQuotationXlsx(q: QuotationExportInput): Buffer {
  const rows = quotationExportRows(q);
  const sheet = XLSX.utils.aoa_to_sheet([["Field", "Value"], ...rows]);
  sheet["!cols"] = [{ wch: 28 }, { wch: 56 }];
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, "Quotation");
  return XLSX.write(book, { type: "buffer", bookType: "xlsx" }) as Buffer;
}

function cell(text: string, bold = false) {
  return new TableCell({
    width: { size: 4500, type: WidthType.DXA },
    children: [
      new Paragraph({
        children: [new TextRun({ text, bold, size: 20 })],
      }),
    ],
  });
}

export async function buildQuotationDocx(q: QuotationExportInput): Promise<Buffer> {
  const template = getQuotationTemplate(q.template_id);
  const items = quotationLineItems(q);
  const advances = quotationAdvanceItems(q);
  const payable = calcQuotationPayable(q.total, q.token_amount, q.booking_amount);
  const propertyLine = [
    q.property_title,
    q.property_code ? `(${q.property_code})` : null,
    [q.property_locality, q.property_city].filter(Boolean).join(", ") || null,
  ]
    .filter(Boolean)
    .join(" · ");

  const moneyRows = [
    ...items.map(
      (item) =>
        new TableRow({
          children: [cell(item.label), cell(formatInr(item.amount))],
        }),
    ),
    new TableRow({
      children: [cell("Total consideration", true), cell(formatInr(q.total), true)],
    }),
    ...advances.map(
      (item) =>
        new TableRow({
          children: [cell(`${item.label} (advance)`), cell(formatInr(item.amount))],
        }),
    ),
  ];

  const doc = new Document({
    sections: [
      {
        properties: {},
        children: [
          new Paragraph({
            heading: HeadingLevel.HEADING_1,
            children: [new TextRun({ text: "Property Quotation", bold: true })],
          }),
          new Paragraph({
            children: [
              new TextRun({
                text: `${q.quotation_number} · ${template.name}`,
                italics: true,
              }),
            ],
          }),
          new Paragraph({ text: "" }),
          new Paragraph({
            children: [
              new TextRun({
                text: q.recipient_name
                  ? `Prepared for: ${q.recipient_name}`
                  : "Prepared for: Prospective buyer",
              }),
            ],
          }),
          q.recipient_whatsapp
            ? new Paragraph({
                children: [new TextRun({ text: `WhatsApp: ${q.recipient_whatsapp}` })],
              })
            : new Paragraph({ text: "" }),
          new Paragraph({
            children: [
              new TextRun({
                text: q.dealer_name
                  ? `From: ${q.dealer_name}${q.dealer_phone ? ` · ${q.dealer_phone}` : ""}`
                  : "From: Property dealer",
              }),
            ],
          }),
          new Paragraph({ text: "" }),
          new Paragraph({
            heading: HeadingLevel.HEADING_2,
            children: [new TextRun({ text: "Property", bold: true })],
          }),
          new Paragraph({ text: propertyLine || "Inventory property" }),
          q.bhk != null || q.area != null
            ? new Paragraph({
                text: [
                  q.bhk != null ? `${q.bhk} BHK` : null,
                  q.area != null ? `${q.area} ${q.area_unit || "sqft"}` : null,
                  q.property_type || null,
                ]
                  .filter(Boolean)
                  .join(" · "),
              })
            : new Paragraph({ text: "" }),
          new Paragraph({ text: "" }),
          new Paragraph({
            heading: HeadingLevel.HEADING_2,
            children: [new TextRun({ text: "Commercials", bold: true })],
          }),
          new Table({
            width: { size: 9000, type: WidthType.DXA },
            rows: [
              new TableRow({
                children: [cell("Particulars", true), cell("Amount (INR)", true)],
              }),
              ...moneyRows,
              new TableRow({
                children: [cell("Balance payable", true), cell(formatInr(payable), true)],
              }),
            ],
          }),
          new Paragraph({ text: "" }),
          q.payment_terms
            ? new Paragraph({
                children: [
                  new TextRun({ text: "Payment terms: ", bold: true }),
                  new TextRun(q.payment_terms),
                ],
              })
            : new Paragraph({ text: "" }),
          q.validity_date
            ? new Paragraph({
                children: [
                  new TextRun({ text: "Valid till: ", bold: true }),
                  new TextRun(String(q.validity_date).slice(0, 10)),
                ],
              })
            : new Paragraph({ text: "" }),
          q.possession_timeline
            ? new Paragraph({
                children: [
                  new TextRun({ text: "Possession: ", bold: true }),
                  new TextRun(q.possession_timeline),
                ],
              })
            : new Paragraph({ text: "" }),
          q.special_instructions
            ? new Paragraph({
                children: [
                  new TextRun({ text: "Special instructions: ", bold: true }),
                  new TextRun(q.special_instructions),
                ],
              })
            : new Paragraph({ text: "" }),
          q.terms
            ? new Paragraph({
                spacing: { before: 200 },
                children: [
                  new TextRun({ text: "Terms & conditions: ", bold: true }),
                  new TextRun(q.terms),
                ],
              })
            : new Paragraph({ text: "" }),
          q.include_visit_invite
            ? new Paragraph({
                alignment: AlignmentType.LEFT,
                spacing: { before: 200 },
                children: [
                  new TextRun({
                    text: "Site visit: Please reply with a preferred date and time to schedule a visit.",
                    italics: true,
                  }),
                ],
              })
            : new Paragraph({ text: "" }),
        ],
      },
    ],
  });

  return Buffer.from(await Packer.toBuffer(doc));
}
