export interface ParsedMpesaMerchantQr {
  serviceType: 'pay_bill' | 'buy_goods';
  merchantName: string;
  businessNumber: string;
  accountNumber: string;
  tillNumber: string;
  amountKes?: number;
  rawPayload: string;
  formatLabel: string;
}

const KNOWN_PAYBILL_NAMES: Record<string, string> = {
  '888880': 'KPLC Prepaid',
  '888888': 'KPLC Postpaid',
  '444400': 'Nairobi Water',
  '150501': 'Safaricom Home Fibre',
  '247247': 'Equity Bank',
  '522522': 'KCB Bank',
  '400200': 'Co-op Bank',
  '444900': 'DStv Kenya',
  '200222': 'SHA / NHIF',
  '320320': 'Zuku Fiber',
};

function sanitizeDigits(val: unknown): string {
  return String(val ?? '').replace(/\D/g, '');
}

function sanitizeAmountKes(val: unknown): number | undefined {
  const num = Number(String(val ?? '').replace(/,/g, '').trim());
  if (Number.isFinite(num) && num >= 10 && num <= 10_000_000) {
    return Math.round(num);
  }
  return undefined;
}

function cleanText(val: unknown, maxLen = 60): string {
  return String(val ?? '')
    .replace(/[\r\n]+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

/**
 * Parses ISO/IEC EMVCo Merchant-Presented TLV QR strings (starting with "000201").
 */
function parseEmvCoTlv(input: string): Record<string, string> {
  const tags: Record<string, string> = {};
  let idx = 0;
  while (idx + 4 <= input.length) {
    const tag = input.slice(idx, idx + 2);
    const lenStr = input.slice(idx + 2, idx + 4);
    const len = Number(lenStr);
    if (!/^\d{2}$/.test(tag) || !Number.isInteger(len) || len < 0) break;
    const start = idx + 4;
    const end = start + len;
    if (end > input.length) break;
    tags[tag] = input.slice(start, end);
    idx = end;
  }
  return tags;
}

function parseEmvCoMpesaQr(raw: string): ParsedMpesaMerchantQr | null {
  if (!raw.startsWith('000201')) return null;
  const top = parseEmvCoTlv(raw);
  const merchantName = cleanText(top['59'] || '');
  const amountKes = sanitizeAmountKes(top['54']);

  // Look inside Merchant Account Information tags 26-51 and Additional Data tag 62
  const merchantInfoBlocks: string[] = [];
  for (let t = 26; t <= 51; t++) {
    const key = String(t).padStart(2, '0');
    if (top[key]) merchantInfoBlocks.push(top[key]);
  }
  const additional = top['62'] ? parseEmvCoTlv(top['62']) : {};
  const fallbackBillRef = cleanText(additional['01'] || additional['05'] || '');

  for (const block of merchantInfoBlocks) {
    const sub = parseEmvCoTlv(block);
    const values = Object.values(sub).map((v) => v.trim());
    const joined = values.join(' ').toUpperCase();

    // Detect explicit PB / BG indicator inside sub-tags
    const numericCandidates = values
      .map((v) => v.replace(/\D/g, ''))
      .filter((d) => d.length >= 4 && d.length <= 8);

    if (joined.includes('PB') || joined.includes('PAYBILL')) {
      const biz = numericCandidates[0] || '';
      const acc =
        cleanText(sub['02'] || sub['03'] || fallbackBillRef) ||
        (numericCandidates[1] && numericCandidates[1] !== biz ? numericCandidates[1] : '');
      if (biz.length >= 4) {
        return {
          serviceType: 'pay_bill',
          merchantName: merchantName || KNOWN_PAYBILL_NAMES[biz] || `PayBill ${biz}`,
          businessNumber: biz,
          accountNumber: acc,
          tillNumber: '',
          amountKes,
          rawPayload: raw,
          formatLabel: 'EMVCo M-Pesa PayBill QR',
        };
      }
    }

    if (
      joined.includes('BG') ||
      joined.includes('TILL') ||
      joined.includes('BUY GOODS') ||
      joined.includes('MPESA') ||
      numericCandidates.length > 0
    ) {
      const tillOrBiz = numericCandidates[0] || '';
      const nestedAccount = cleanText(sub['02'] || sub['03'] || fallbackBillRef);
      if (tillOrBiz.length >= 4) {
        if ((nestedAccount && nestedAccount !== tillOrBiz) || KNOWN_PAYBILL_NAMES[tillOrBiz]) {
          return {
            serviceType: 'pay_bill',
            merchantName:
              merchantName || KNOWN_PAYBILL_NAMES[tillOrBiz] || `PayBill ${tillOrBiz}`,
            businessNumber: tillOrBiz,
            accountNumber: nestedAccount !== tillOrBiz ? nestedAccount : '',
            tillNumber: '',
            amountKes,
            rawPayload: raw,
            formatLabel: 'EMVCo M-Pesa PayBill QR',
          };
        }
        return {
          serviceType: 'buy_goods',
          merchantName: merchantName || `Till ${tillOrBiz}`,
          businessNumber: '',
          accountNumber: '',
          tillNumber: tillOrBiz,
          amountKes,
          rawPayload: raw,
          formatLabel: 'EMVCo M-Pesa Buy Goods QR',
        };
      }
    }
  }

  return null;
}

export function parseMpesaMerchantQr(
  rawText: string,
  preferredType?: 'pay_bill' | 'buy_goods'
): ParsedMpesaMerchantQr | null {
  const raw = String(rawText || '').trim();
  if (!raw) return null;

  // 1. EMVCo M-Pesa QR ("000201...")
  const emvResult = parseEmvCoMpesaQr(raw);
  if (emvResult) return emvResult;

  // 2. JSON payload (POS / QR terminal JSON)
  if (raw.startsWith('{') && raw.endsWith('}')) {
    try {
      const obj = JSON.parse(raw) as Record<string, unknown>;
      const typeRaw = String(obj.type || obj.channel || obj.serviceType || '').toLowerCase();
      const paybill = sanitizeDigits(
        obj.paybill ?? obj.businessNumber ?? obj.businessNo ?? obj.shortcode
      );
      const till = sanitizeDigits(obj.till ?? obj.tillNumber ?? obj.tillNo);
      const account = cleanText(obj.account ?? obj.accountNumber ?? obj.accountNo ?? obj.ref);
      const merchantName = cleanText(
        obj.name ?? obj.merchant ?? obj.merchantName ?? obj.businessName ?? obj.recipientName
      );
      const amountKes = sanitizeAmountKes(obj.amount ?? obj.amountKes ?? obj.kes);

      if (
        (typeRaw.includes('pb') || typeRaw.includes('paybill') || typeRaw.includes('pay_bill') || paybill.length >= 4) &&
        (paybill.length >= 4 || till.length >= 4)
      ) {
        const biz = paybill.length >= 4 ? paybill : till;
        return {
          serviceType: 'pay_bill',
          merchantName: merchantName || KNOWN_PAYBILL_NAMES[biz] || `PayBill ${biz}`,
          businessNumber: biz,
          accountNumber: account,
          tillNumber: '',
          amountKes,
          rawPayload: raw,
          formatLabel: 'M-Pesa PayBill JSON QR',
        };
      }

      const finalTill = till.length >= 4 ? till : sanitizeDigits(obj.number ?? obj.code);
      if (finalTill.length >= 4 && finalTill.length <= 8) {
        return {
          serviceType: 'buy_goods',
          merchantName: merchantName || `Till ${finalTill}`,
          businessNumber: '',
          accountNumber: '',
          tillNumber: finalTill,
          amountKes,
          rawPayload: raw,
          formatLabel: 'M-Pesa Buy Goods JSON QR',
        };
      }
    } catch {
      // Continue to URI/delimited formats
    }
  }

  // 3. URI / URL query string (mpesa://pay?... or https://.../?till=...)
  if (/^(mpesa|safaricom|https?):\/\//i.test(raw) || raw.includes('?')) {
    try {
      const normalizedUrl = raw.startsWith('http')
        ? raw
        : raw.includes('://')
        ? `https://qr.local/${raw.split('://')[1]}`
        : `https://qr.local/?${raw.replace(/^\?/, '')}`;
      const u = new URL(normalizedUrl);
      const params = u.searchParams;
      const typeParam = (params.get('type') || params.get('service') || '').toLowerCase();
      const paybill = sanitizeDigits(
        params.get('paybill') || params.get('business') || params.get('businessNumber') || params.get('pb')
      );
      const till = sanitizeDigits(
        params.get('till') || params.get('tillNumber') || params.get('bg')
      );
      const account = cleanText(
        params.get('account') || params.get('accountNumber') || params.get('acc') || params.get('ref')
      );
      const merchantName = cleanText(
        params.get('name') || params.get('merchant') || params.get('businessName') || params.get('store')
      );
      const amountKes = sanitizeAmountKes(params.get('amount') || params.get('kes'));

      if (paybill.length >= 4 || typeParam.includes('paybill') || typeParam === 'pb') {
        const biz = paybill.length >= 4 ? paybill : till;
        if (biz.length >= 4 && biz.length <= 8) {
          return {
            serviceType: 'pay_bill',
            merchantName: merchantName || KNOWN_PAYBILL_NAMES[biz] || `PayBill ${biz}`,
            businessNumber: biz,
            accountNumber: account,
            tillNumber: '',
            amountKes,
            rawPayload: raw,
            formatLabel: 'M-Pesa PayBill URI QR',
          };
        }
      }

      if (till.length >= 4 && till.length <= 8) {
        return {
          serviceType: 'buy_goods',
          merchantName: merchantName || `Till ${till}`,
          businessNumber: '',
          accountNumber: '',
          tillNumber: till,
          amountKes,
          rawPayload: raw,
          formatLabel: 'M-Pesa Buy Goods URI QR',
        };
      }
    } catch {
      // Continue to delimited formats
    }
  }

  // 4. Delimited M-Pesa QR ("BG|554433|Naivas|450", "PB*888880*142908812*KPLC*1000")
  if (/[|*]/.test(raw)) {
    const parts = raw.split(/[|*]/).map((p) => p.trim());
    const prefix = (parts[0] || '').toUpperCase();
    if (prefix === 'BG' || prefix === 'TILL' || prefix === 'BUYGOODS') {
      const till = sanitizeDigits(parts[1]);
      if (till.length >= 4 && till.length <= 8) {
        const maybeAmount = sanitizeAmountKes(parts[3] ?? parts[2]);
        const maybeName =
          parts[2] && !/^\d+(\.\d+)?$/.test(parts[2]) ? cleanText(parts[2]) : '';
        return {
          serviceType: 'buy_goods',
          merchantName: maybeName || `Till ${till}`,
          businessNumber: '',
          accountNumber: '',
          tillNumber: till,
          amountKes: maybeAmount,
          rawPayload: raw,
          formatLabel: 'Safaricom Buy Goods QR',
        };
      }
    }

    if (prefix === 'PB' || prefix === 'PAYBILL') {
      const biz = sanitizeDigits(parts[1]);
      if (biz.length >= 4 && biz.length <= 8) {
        const account = cleanText(parts[2]);
        const maybeName =
          parts[3] && !/^\d+(\.\d+)?$/.test(parts[3]) ? cleanText(parts[3]) : '';
        const maybeAmount = sanitizeAmountKes(parts[4] ?? parts[3]);
        return {
          serviceType: 'pay_bill',
          merchantName: maybeName || KNOWN_PAYBILL_NAMES[biz] || `PayBill ${biz}`,
          businessNumber: biz,
          accountNumber: account,
          tillNumber: '',
          amountKes: maybeAmount,
          rawPayload: raw,
          formatLabel: 'Safaricom PayBill QR',
        };
      }
    }
  }

  // 5. Key-value text lines ("Paybill: 888880\nAccount: 12345" or "Till Number: 567890")
  const paybillMatch = raw.match(/(?:pay\s*bill|business(?:\s*(?:no|number))?)[:=\s-]+(\d{4,8})/i);
  const accountMatch = raw.match(/(?:account(?:\s*(?:no|number))?|acc|ref(?:erence)?)[:=\s-]+([A-Za-z0-9\-_/]{1,40})/i);
  const tillMatch = raw.match(/(?:till(?:\s*(?:no|number))?|buy\s*goods)[:=\s-]+(\d{4,8})/i);
  const nameMatch = raw.match(/(?:merchant|shop|store|business\s*name|name)[:=\s-]+([^\n|;]{2,60})/i);
  const amountMatch = raw.match(/(?:amount|kes|ksh)[:=\s-]+(\d+(?:\.\d+)?)/i);

  if (paybillMatch) {
    const biz = paybillMatch[1];
    return {
      serviceType: 'pay_bill',
      merchantName: cleanText(nameMatch?.[1]) || KNOWN_PAYBILL_NAMES[biz] || `PayBill ${biz}`,
      businessNumber: biz,
      accountNumber: cleanText(accountMatch?.[1]),
      tillNumber: '',
      amountKes: sanitizeAmountKes(amountMatch?.[1]),
      rawPayload: raw,
      formatLabel: 'M-Pesa PayBill Text QR',
    };
  }

  if (tillMatch) {
    const till = tillMatch[1];
    return {
      serviceType: 'buy_goods',
      merchantName: cleanText(nameMatch?.[1]) || `Till ${till}`,
      businessNumber: '',
      accountNumber: '',
      tillNumber: till,
      amountKes: sanitizeAmountKes(amountMatch?.[1]),
      rawPayload: raw,
      formatLabel: 'M-Pesa Buy Goods Text QR',
    };
  }

  // 6. Plain 4-8 digit merchant code sticker
  const plainDigits = raw.replace(/\s+/g, '');
  if (/^\d{4,8}$/.test(plainDigits)) {
    if (KNOWN_PAYBILL_NAMES[plainDigits] || preferredType === 'pay_bill') {
      return {
        serviceType: 'pay_bill',
        merchantName: KNOWN_PAYBILL_NAMES[plainDigits] || `PayBill ${plainDigits}`,
        businessNumber: plainDigits,
        accountNumber: '',
        tillNumber: '',
        rawPayload: raw,
        formatLabel: 'Merchant PayBill Code',
      };
    }
    return {
      serviceType: 'buy_goods',
      merchantName: `Merchant Till ${plainDigits}`,
      businessNumber: '',
      accountNumber: '',
      tillNumber: plainDigits,
      rawPayload: raw,
      formatLabel: 'Merchant Buy Goods Till',
    };
  }

  return null;
}
