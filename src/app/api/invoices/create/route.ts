export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from "next/server";

/**
 * POST /api/invoices/create
 * Creates a QB invoice from parsed/reviewed data.
 * Also links it to an order in our system.
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { customerName, customerEmail: rawEmail, qbCustomerId, shippingAddress, lineItems, notes, paymentTerms, orderId, overrideOrderLineItems } = body;

    // Clean and validate email(s) — QB supports comma-separated, no spaces, max 100 chars
    const customerEmail = rawEmail
      ? (rawEmail as string).split(",").map((e: string) => e.trim()).filter(Boolean).join(",")
      : null;

    if (!customerName) return NextResponse.json({ error: "Customer name required" }, { status: 400 });
    if (!lineItems?.length) return NextResponse.json({ error: "Line items required" }, { status: 400 });

    // Validate each email has an @ sign (QB will reject RFC 822 violations)
    if (customerEmail) {
      const invalid = customerEmail.split(",").find((e: string) => !e.includes("@"));
      if (invalid) {
        return NextResponse.json({ error: `Invalid email address: ${invalid}` }, { status: 400 });
      }
    }

    const { prisma } = await import("@/lib/prisma");
    const { qbFetch } = await import("@/lib/quickbooks");
    const { mapToQBItem } = await import("@/lib/invoice-parser");

    // Step 1: Find or create QB customer
    let custId = qbCustomerId;
    if (!custId) {
      // Create new customer in QB
      const createRes = await qbFetch("/customer", {
        method: "POST",
        body: {
          DisplayName: customerName,
          ...(customerEmail ? { PrimaryEmailAddr: { Address: customerEmail } } : {}),
          ...(shippingAddress ? {
            ShipAddr: {
              Line1: shippingAddress.line1 || "",
              City: shippingAddress.city || "",
              CountrySubDivisionCode: shippingAddress.state || "",
              PostalCode: shippingAddress.zip || "",
            },
          } : {}),
        },
      }) as { Customer: { Id: string } };
      custId = createRes.Customer.Id;
    }

    // Step 2: Build QB invoice lines
    const qbLines = lineItems.map((item: { productType: string; size: string; description: string; quantity: number; unitPrice: number }, i: number) => {
      const qbItem = mapToQBItem(item.productType, item.size);
      return {
        LineNum: i + 1,
        Amount: item.quantity * item.unitPrice,
        DetailType: "SalesItemLineDetail",
        Description: item.description,
        SalesItemLineDetail: {
          ...(qbItem ? { ItemRef: { value: qbItem.id, name: qbItem.name } } : { ItemRef: { value: "1", name: "Services" } }),
          Qty: item.quantity,
          UnitPrice: item.unitPrice,
        },
      };
    });

    // Step 3: Get the next invoice number (highest existing + 1)
    // QB doesn't support ORDER BY DocNumber, so we fetch recent invoices
    // and find the max number ourselves.
    let nextDocNumber: string | undefined;
    try {
      const invoicesRes = await qbFetch(
        `/query?query=${encodeURIComponent("SELECT DocNumber FROM Invoice MAXRESULTS 1000")}`
      ) as { QueryResponse: { Invoice?: Array<{ DocNumber: string }> } };
      const invoices = invoicesRes.QueryResponse?.Invoice || [];
      let maxNum = 0;
      for (const inv of invoices) {
        const num = parseInt(inv.DocNumber, 10);
        if (!isNaN(num) && num > maxNum) {
          maxNum = num;
        }
      }
      if (maxNum > 0) {
        nextDocNumber = String(maxNum + 1);
      }
    } catch { /* If query fails, let QB auto-assign */ }

    // Step 4: Create QB invoice
    const invoiceRes = await qbFetch("/invoice", {
      method: "POST",
      body: {
        ...(nextDocNumber ? { DocNumber: nextDocNumber } : {}),
        CustomerRef: { value: custId },
        ...(customerEmail ? {
          BillEmail: { Address: customerEmail },
          BillEmailBcc: { Address: "admin@atelier.example" },
        } : {}),
        ...(shippingAddress ? {
          BillAddr: {
            Line1: shippingAddress.line1 || "",
            City: shippingAddress.city || "",
            CountrySubDivisionCode: shippingAddress.state || "",
            PostalCode: shippingAddress.zip || "",
          },
          ShipAddr: {
            Line1: shippingAddress.line1 || "",
            City: shippingAddress.city || "",
            CountrySubDivisionCode: shippingAddress.state || "",
            PostalCode: shippingAddress.zip || "",
          },
        } : {}),
        ...(notes ? { CustomerMemo: { value: notes } } : {}),
        Line: qbLines,
      },
    }) as { Invoice: { Id: string; DocNumber: string; TotalAmt: number } };

    const invoice = invoiceRes.Invoice;

    // Step 4: Link to order in our system if provided
    if (orderId) {
      const order = await prisma.order.findUnique({ where: { id: orderId }, include: { financials: true } });
      if (order) {
        await prisma.order.update({
          where: { id: orderId },
          data: { invoiceStatus: "INVOICE_SENT", invoicedDate: new Date() },
        });
        if (order.financials) {
          await prisma.orderFinancials.update({
            where: { id: order.financials.id },
            data: {
              invoiceTotal: invoice.TotalAmt,
              invoiceNumber: invoice.DocNumber,
              quickbooksInvoiceId: String(invoice.Id),
              invoiceSent: true,
              invoiceSentDate: new Date(),
            },
          });
        }
        // Override order line items if requested
        if (overrideOrderLineItems) {
          await prisma.orderLineItem.deleteMany({ where: { orderId } });
          for (const item of lineItems) {
            await prisma.orderLineItem.create({
              data: {
                orderId,
                productType: item.productType?.toUpperCase().includes("SWEATER") ? "SWEATER"
                  : item.productType?.toUpperCase().includes("POLO") ? "POLO"
                  : "PAJAMAS",
                style: item.description || null,
                size: item.size || null,
                quantity: item.quantity,
                unitCost: (item.unitPrice || 0) * 0.4,
                unitPrice: item.unitPrice || 0,
              },
            });
          }
        }

        await prisma.activityLog.create({
          data: {
            orderId, clientId: order.clientId, eventType: "INVOICE_CHANGE", user: "system",
            action: `QB Invoice #${invoice.DocNumber} created ($${invoice.TotalAmt})${overrideOrderLineItems ? " — order line items updated" : ""}`,
          },
        });
      }
    }

    return NextResponse.json({
      success: true,
      invoice: {
        id: invoice.Id,
        docNumber: invoice.DocNumber,
        total: invoice.TotalAmt,
        qbCustomerId: custId,
      },
    });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Create failed" }, { status: 500 });
  }
}
