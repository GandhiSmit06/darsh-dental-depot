import { ist } from "@/lib/billing/books";
import { toast } from "sonner";
export function Statement({
  title,
  head,
  rows,
}: {
  title: string;
  head: string[];
  rows: () => string[][];
}) {
  function print() {
    const win = window.open("", "_blank");
    if (!win) {
      toast.error("Allow pop-ups to print the statement.");
      return;
    }
    win.opener = null;
    const doc = win.document;
    doc.title = "Darsh statement " + ist();
    const style = doc.createElement("style");
    style.textContent =
      "body{font:14px system-ui;color:#173436;margin:5%}h1{border-bottom:2px solid;padding-bottom:16px}table{border-collapse:collapse;width:100%;font-size:12px}td,th{padding:9px;border-bottom:1px solid #ccd7d5;text-align:left;overflow-wrap:anywhere}tr{break-inside:avoid}th{background:#edf7f3}@media print{button{display:none}body{margin:0}}";
    doc.head.append(style);
    const h = doc.createElement("h1"),
      p = doc.createElement("p"),
      table = doc.createElement("table"),
      button = doc.createElement("button");
    h.textContent = "Darsh Dental Depot";
    p.textContent = title + " · " + ist() + " · Account statement only";
    button.textContent = "Print or save as PDF";
    button.onclick = () => win.print();
    const header = table.createTHead().insertRow();
    for (const label of head) {
      const cell = doc.createElement("th");
      cell.textContent = label;
      header.append(cell);
    }
    const body = table.createTBody();
    for (const row of rows()) {
      const tr = body.insertRow();
      for (const value of row) tr.insertCell().textContent = value;
    }
    doc.body.append(button, h, p, table);
    win.print();
  }
  return (
    <button type="button" onClick={print}>
      Print / PDF
    </button>
  );
}
