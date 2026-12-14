"use client";

import React from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { TallyGstInvoice, type InvoiceOrderData } from "./TallyGstInvoice";
import { FileText, Printer } from "lucide-react";

interface InvoiceModalProps {
  isOpen: boolean;
  onClose: () => void;
  orderData: InvoiceOrderData | null;
}

export function InvoiceModal({ isOpen, onClose, orderData }: InvoiceModalProps) {
  if (!orderData) return null;

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="bill-dialog grid-cols-[minmax(0,1fr)] max-w-4xl max-h-[92vh] overflow-y-auto p-4 sm:p-6 rounded-3xl border border-border/80 shadow-2xl bg-background/95 backdrop-blur-md">
        <DialogHeader className="flex flex-row items-center justify-between pb-2 border-b border-border/60">
          <DialogTitle className="text-lg font-bold font-heading flex items-center gap-2">
            <FileText className="h-5 w-5 text-primary" />
            {orderData.invoiceNumber || "Order summary"}
          </DialogTitle>
        </DialogHeader>

        <button
          className="flex items-center gap-2 justify-self-start text-primary"
          onClick={() => window.print()}
        >
          <Printer size={18} />
          Print or save PDF
        </button>
        <div className="bill-scroll overflow-x-auto">
          <TallyGstInvoice order={orderData} />
        </div>
      </DialogContent>
    </Dialog>
  );
}
