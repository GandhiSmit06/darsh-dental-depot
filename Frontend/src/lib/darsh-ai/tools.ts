import { liveCatalog, doctorApi, type ProductResponse } from "@/lib/api";
import { supabase } from "@/lib/supabase";
import { invoiceReady } from "@/lib/billing/invoice-release";
import { catalogue, normalize } from "./search";
import { actions, type Plan } from "./plan";
import { ask } from "@/lib/chatbot/chat-engine";
import { ist, money, getBooks, summarize, balanceMap, demandHistory } from "@/lib/billing/books";

export type Line = { id: string; quantity: number; price: number; name: string };
export type Pick = {
  quantity: number;
  term: string;
  options: ProductResponse[];
  uncertain?: boolean;
  checkCount?: boolean;
};
export type Answer = {
  text: string;
  facts?: string[];
  tab?: string;
  url?: string;
  groups?: Pick[];
  seed?: string;
};
export function period(key: string) {
  const today = ist(),
    month = today.slice(0, 7);
  if (key === "today") return today;
  if (key === "yesterday") return ist(new Date(Date.parse(today) - 86400000));
  if (key === "month") return month;
  if (key === "lastMonth") return ist(new Date(Date.parse(month + "-01") - 86400000)).slice(0, 7);
  if (key === "nextMonth")
    return ist(new Date(Date.parse(month + "-01") + 32 * 86400000)).slice(0, 7);
  return "";
}
const metrics = {
  sales: ["Sales before tax", "કર પહેલાંનું વેચાણ", "कर से पहले बिक्री"],
  profit: ["Profit / loss", "નફો કે નુકસાન", "लाभ या हानि"],
  purchases: ["Purchases before tax", "કર પહેલાંની ખરીદી", "कर से पहले खरीद"],
  expenses: ["Expenses", "ખર્ચ", "खर्च"],
  cash: ["Cash movement", "રોકડ ફેરફાર", "नकद बदलाव"],
  bank: ["Bank and UPI movement", "બેંક અને UPI ફેરફાર", "बैंक और UPI बदलाव"],
};
export async function resolve(
  plan: Plan,
  role: "doctor" | "shop_owner",
  signal: AbortSignal,
  prior: string,
): Promise<Answer> {
  const { intent: k, lang, items, under } = plan,
    owner = role === "shop_owner",
    date = period(plan.period);
  const t = (en: string, gu: string, hi: string) => (lang === "gu" ? gu : lang === "hi" ? hi : en);
  const status = (value: string) =>
    new Map([
      ["pending", t("Pending", "બાકી", "लंबित")],
      ["processing", t("Preparing", "તૈયાર થઈ રહ્યું છે", "तैयार हो रहा है")],
      ["shipped", t("Out for delivery", "ડિલિવરી માટે રવાના", "डिलीवरी के लिए रवाना")],
      ["delivered", t("Delivered", "પહોંચાડ્યું", "पहुँचा दिया गया")],
      ["cancelled", t("Cancelled", "રદ કરેલ", "रद्द")],
      ["checking", t("Checking", "તપાસ ચાલુ છે", "जाँच जारी है")],
      ["available", t("Available", "ઉપલબ્ધ", "उपलब्ध")],
      ["unavailable", t("Unavailable", "ઉપલબ્ધ નથી", "उपलब्ध नहीं")],
    ]).get(value) ?? value;
  const help = {
    text: t(
      "I can help with depot products, orders and your portal. What would you like to check?",
      "હું ડેપોના ઉત્પાદનો, ઓર્ડર અને તમારા ખાતામાં મદદ કરી શકું છું. શું શોધવું છે?",
      "मैं डिपो के सामान, ऑर्डर और आपके खाते में मदद कर सकता हूँ। क्या देखना है?",
    ),
  };
  if (!actions(role).includes(k) || k === "unknown" || k === "help") return help;
  if (!owner && k === "language")
    return {
      text: t(
        "I’ll reply in English for this conversation.",
        "હવે હું આ વાતચીતમાં ગુજરાતીમાં જવાબ આપીશ.",
        "अब मैं इस बातचीत में हिंदी में जवाब दूँगा।",
      ),
    };
  if (k === "contact")
    return {
      text: t(
        "Open private messages to talk to the shop.",
        "દુકાન સાથે વાત કરવા સંદેશા ખોલો.",
        "दुकान से बात करने के लिए चैट खोलें।",
      ),
      tab: "messages",
    };
  if (k === "support") {
    const [answer] = await ask(plan.transcript, role, prior, signal, owner ? "en" : lang);
    if (
      !owner &&
      lang !== "en" &&
      answer &&
      !(lang === "gu" ? /[\u0a80-\u0aff]/ : /[\u0900-\u097f]/).test(answer.text)
    )
      return {
        text: t(
          "Translation unavailable.",
          "હાલ અનુવાદ ઉપલબ્ધ નથી. ફરી પ્રયાસ કરો અથવા દુકાનને સંદેશ મોકલો.",
          "अभी अनुवाद उपलब्ध नहीं है। फिर कोशिश करें या दुकान को संदेश भेजें।",
        ),
        tab: "messages",
      };
    return answer ? { text: answer.text, url: answer.link } : help;
  }
  if (k === "requests") {
    const query = supabase
      .from("product_requests")
      .select("item,quantity,status")
      .neq("status", "closed")
      .order("updated_at", { ascending: false })
      .limit(6);
    if (!owner) {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) throw Error();
      query.eq("doctor_id", session.user.id);
    }
    const { data, error } = await query;
    if (error) throw error;
    return {
      text: t("Recent open requests", "તાજેતરની ખુલ્લી વિનંતીઓ", "हाल के खुले अनुरोध"),
      facts: data.map((r) => r.item + " × " + r.quantity + " · " + status(r.status)),
      tab: "requests",
    };
  }
  if (k === "request")
    return {
      text: t(
        "Review the details before sending to the shop.",
        "મોકલતા પહેલાં વિગતો તપાસો.",
        "भेजने से पहले विवरण देखें।",
      ),
      seed: items[0]?.name || "",
      tab: "request-new",
    };
  if (owner && Object.hasOwn(metrics, k)) {
    if (!date || plan.period === "nextMonth")
      return {
        text: t(
          "Which period? Today, yesterday, this month or last month?",
          "આજે, ગઈકાલે, આ મહિને કે ગયા મહિને?",
          "आज, कल, इस महीने या पिछले महीने?",
        ),
        tab: "reports",
      };
    const { rows, ready } = await getBooks();
    if (!ready) throw Error();
    const tag = k as keyof typeof metrics;
    const value = summarize(rows.filter((r) => r.day.startsWith(date)))[tag];
    return {
      text:
        date +
        " · " +
        t(...(metrics[tag] as [string, string, string])) +
        " · " +
        (value === null
          ? t("Missing cost records", "ખરીદ કિંમત અધૂરી છે", "लागत अधूरी है")
          : money(value)),
      tab: "reports",
    };
  }
  if (owner && (k === "dues" || k === "suppliers")) {
    const { rows, ready } = await getBooks();
    if (!ready) throw Error();
    const balances = balanceMap(rows),
      group = new Map<string, number>();
    for (const b of rows)
      if ((k === "dues" ? ["sale", "web"] : ["purchase"]).includes(b.kind)) {
        const n = balances.get(b.id) || 0;
        if (n > 0) group.set(b.party, (group.get(b.party) || 0) + n);
      }
    const list = Array.from(group).sort((a, b) => b[1] - a[1]);
    return {
      text:
        (k === "dues"
          ? t("Clinic balances", "ક્લિનિક પાસેથી લેવાના", "क्लिनिक से बकाया")
          : t("Supplier balances", "સપ્લાયરને દેવાના", "सप्लायर को बकाया")) +
        " · " +
        money(list.reduce((n, r) => n + r[1], 0) / 100) +
        " · " +
        t("Current, by billing name", "હાલ, બિલના નામ મુજબ", "वर्तमान, बिल के नाम से"),
      facts: list.slice(0, 8).map(([name, n]) => name + " · " + money(n / 100)),
      tab: "dues",
    };
  }
  if (owner && (k === "stock" || k === "expiry" || k === "restock")) {
    const goods = await liveCatalog(true);
    const history = k === "restock" ? (await demandHistory()).demand : null;
    const facts = goods.flatMap((p) => {
      const exp = p.expiryDate;
      if (k === "expiry")
        return exp &&
          p.stock > 0 &&
          (date
            ? exp.startsWith(date)
            : exp >= ist() && Date.parse(exp) - Date.parse(ist()) <= 90 * 86400000)
          ? [p.name + " · " + exp]
          : [];
      if (k === "stock") return p.stock < 5 ? [p.name + " · " + p.stock] : [];
      const need = Math.ceil(((history?.get(p._id) || 0) * 7) / 30) - p.stock;
      return need > 0 ? [p.name + " · +" + need] : [];
    });
    return {
      text:
        (k === "expiry"
          ? t("Expiry", "સમાપ્તિ", "समाप्ति") + " " + (date || "90 days")
          : k === "stock"
            ? t("Below five units", "પાંચથી ઓછો સ્ટોક", "पाँच से कम स्टॉक")
            : t(
                "7-day restock estimate from 30 days of sales",
                "૩૦ દિવસના વેચાણથી ૭ દિવસનો અંદાજ",
                "३० दिन की बिक्री से ७ दिन का अनुमान",
              )) +
        " · " +
        facts.length,
      facts: facts.slice(0, 10),
      tab: "inventory",
    };
  }
  if (owner && (k === "orders" || k === "delivery")) {
    const { count, error } = await supabase
      .from("orders")
      .select("id", { count: "exact", head: true })
      .in("order_status", ["pending", "processing", "shipped"]);
    if (error) throw error;
    return { text: t("Active orders", "ચાલુ ઓર્ડર", "चालू ऑर्डर") + " · " + count, tab: "orders" };
  }
  if (!owner && ["track", "orders", "invoices", "khata", "reorder"].includes(k)) {
    const { data } = await doctorApi.getOrderHistory();
    const list = data.filter((o) => !date || ist(new Date(o.rawDate)).startsWith(date));
    if (k === "khata") {
      const pending = data.filter((o) => o.status !== "cancelled" && o.paymentStatus === "pending");
      return {
        text:
          t(
            "Website orders pending, including verification",
            "ચકાસણી સહિત વેબ ઓર્ડર બાકી",
            "सत्यापन सहित वेबसाइट पर बकाया",
          ) +
          " · " +
          money(pending.reduce((n, o) => n + o.total, 0)),
        facts: pending.slice(0, 6).map((o) => o.orderId + " · " + money(o.total)),
        tab: "orders",
      };
    }
    if (k === "reorder") {
      const goods = await liveCatalog();
      const qty = new Map<string, { name: string; quantity: number }>();
      for (const o of list.filter((o) => o.status === "delivered").slice(0, date ? list.length : 1))
        for (const l of o.items || []) {
          const id = l.productId || l.name;
          qty.set(id, { name: l.name, quantity: l.quantity + (qty.get(id)?.quantity || 0) });
        }
      const groups = Array.from(qty, ([id, l]) => ({
        term: l.name,
        quantity: l.quantity,
        options: goods.filter((p) => p._id === id),
      }));
      return {
        text:
          (date || t("Last delivery", "છેલ્લી ડિલિવરી", "पिछली डिलीवरी")) +
          " · " +
          t("Review products", "વસ્તુઓ તપાસો", "सामान देखें") +
          " · " +
          groups.length,
        groups,
        tab: "orders",
      };
    }
    const wanted = plan.transcript.match(/ORD-[a-z0-9-]+/i)?.[0];
    const orders = list.filter(
      (o) =>
        (!wanted || o.orderId.toLowerCase() === wanted.toLowerCase()) &&
        (k === "invoices"
          ? invoiceReady(o)
          : k === "track" && !wanted
            ? !["cancelled", "delivered"].includes(o.status)
            : true),
    );
    return {
      text:
        (k === "invoices"
          ? t("Released invoices", "તૈયાર બિલ", "जारी बिल")
          : k === "track"
            ? t("Delivery status", "ડિલિવરીની સ્થિતિ", "डिलीवरी की स्थिति")
            : t("Orders", "ઓર્ડર", "ऑर्डर")) +
        " · " +
        orders.length +
        (k === "track" && orders.length ? " · " + status(orders[0].status) : ""),
      facts: orders
        .slice(0, 6)
        .map((o) =>
          [
            k === "invoices" ? o.invoiceNumber : o.orderId,
            o.date,
            status(o.status),
            money(o.total),
          ].join(" · "),
        ),
      tab: k === "invoices" ? "invoices" : "orders",
    };
  }
  if (["search", "compare", "bill", "purchase", "cart"].includes(k)) {
    if (!items.length && !under)
      return {
        text: t(
          "Which product, brand or SKU?",
          "કઈ વસ્તુ, બ્રાન્ડ કે SKU?",
          "कौन सा सामान, ब्रांड या SKU?",
        ),
        tab: k === "bill" ? "sale" : k === "purchase" ? "purchase" : owner ? "products" : "browse",
      };
    const goods = await liveCatalog(),
      rank = catalogue(goods);
    const groups = (items.length ? items : [{ name: "", quantity: 1 }]).map(
      ({ name, quantity }) => {
        const allowed = (p: ProductResponse) => !under || (p.price ?? p.sellingPrice) < under;
        let options = rank(name).filter(allowed);
        const variant = normalize(name).match(/\b(?:shade )?[abcd][1-4]\b/);
        let uncertain = false;
        if (!options.length && variant) {
          const rest = normalize(name).replace(variant[0], "").trim();
          if (rest) options = rank(rest).filter(allowed);
          uncertain = !!options.length;
        }
        return { term: name, quantity, options: options.slice(0, 5), uncertain };
      },
    );
    const top = groups[0].options[0];
    const text = !top
      ? t("No match for", "કોઈ મેળ નથી", "कोई मिलान नहीं") + " " + groups[0].term
      : groups[0].uncertain
        ? t(
            "Shade not verified. Check with the shop.",
            "શેડની ખાતરી નથી. દુકાનને પૂછો.",
            "शेड की पुष्टि नहीं हुई। दुकान से पूछें।",
          )
        : t("Check the match", "વસ્તુ તપાસો", "सामान जाँचें") +
          " · " +
          top.name +
          " · " +
          money(top.price ?? top.sellingPrice) +
          " · " +
          top.stock +
          " " +
          t("available", "ઉપલબ્ધ", "उपलब्ध");
    return { text, groups, tab: owner ? "products" : "browse" };
  }
  const tabs: Record<string, string> = {
    newProduct: "newProduct",
    books: "books",
    customers: "customers",
    simple: "dashboard",
    inventory: "inventory",
    wishlist: "wishlist",
  };
  return tabs[k]
    ? {
        text: t(
          "Open the portal to review and continue.",
          "આગળ વધવા પોર્ટલ ખોલો.",
          "आगे बढ़ने के लिए पोर्टल खोलें।",
        ),
        tab: tabs[k],
        seed: items[0]?.name,
      }
    : help;
}
