"use client";

import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { TallyGstInvoice, type InvoiceOrderData } from "./TallyGstInvoice";
import { FileText, Printer } from "lucide-react";

interface InvoiceModalProps {
  isOpen: boolean;
  onClose: () => void;
  orderData: InvoiceOrderData | null;
}

export function InvoiceModal({ isOpen, onClose, orderData }: InvoiceModalProps) {
  if (!orderData || !isOpen || typeof document === "undefined") return null;

  function printBill() {
    const title = document.title;
    document.title =
      (orderData?.invoiceNumber || orderData?.orderId || "Order summary").replaceAll("/", "-") +
      " - Darsh Dental Depot";
    try {
      window.print();
    } finally {
      document.title = title;
    }
  }

  return (
    <>
      {createPortal(
        <div className="bill-print" aria-hidden="true">
          <TallyGstInvoice order={orderData} />
        </div>,
        document.body,
      )}
      <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
        <DialogContent className="bill-dialog grid-cols-[minmax(0,1fr)] max-w-4xl max-h-[92dvh] grid-rows-[auto_minmax(0,1fr)] overflow-hidden p-4 sm:p-6 rounded-3xl border border-border/80 shadow-2xl bg-background/95 backdrop-blur-md">
          <DialogHeader className="flex flex-row flex-wrap items-center justify-between gap-3 pr-9 pb-3 border-b border-border/60">
            <DialogTitle className="text-lg font-bold font-heading flex items-center gap-2">
              <FileText className="h-5 w-5 text-primary" />
              {orderData.invoiceNumber || "Order summary"}
            </DialogTitle>
            <Button
              type="button"
              size="lg"
              className="rounded-full px-5 min-h-11 shadow-sm"
              onClick={printBill}
            >
              <Printer size={18} aria-hidden="true" />
              Print or save PDF
            </Button>
          </DialogHeader>
          <div
            className="bill-scroll min-h-0 overflow-auto rounded-xl"
            role="region"
            aria-label="Invoice preview"
            tabIndex={0}
          >
            <TallyGstInvoice order={orderData} />
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
