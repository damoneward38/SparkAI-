import { DatasetRecord, PIIDetection, LicenseDetection } from '../types';

export const initialSampleDatasets: DatasetRecord[] = [
  {
    id: 'ds-cust-support-v1',
    name: 'saas_customer_resolution_qa.parquet',
    description: '12,500 enterprise helpdesk interactions with resolution steps, SLA metrics, and product category metadata.',
    format: 'parquet',
    rowCount: 12500,
    tokenCount: 4850000,
    sizeBytes: 8420000,
    location: 's3://sparkai-datasets/ds-cust-support-v1/saas_customer_resolution_qa.parquet',
    status: 'prep',
    createdAt: '2026-10-24 14:22:00',
    columns: ['ticket_id', 'user_prompt', 'agent_resolution', 'category', 'raw_contact_email'],
    previewRows: [
      {
        ticket_id: 'TCK-8891',
        user_prompt: 'Our SSO SAML integration returns Invalid Assertion from Okta. Contact lead: david.miller@acme-corp.com',
        agent_resolution: 'Ensure the X.509 certificate in config/saml.xml matches the active signing cert in Okta Admin -> Single Sign On.',
        category: 'Authentication',
        raw_contact_email: 'david.miller@acme-corp.com',
      },
      {
        ticket_id: 'TCK-8892',
        user_prompt: 'Webhook timeout when firing invoice.paid event to https://192.168.1.45:8443/listener',
        agent_resolution: 'Configure egress NAT gateway rule and confirm endpoint returns HTTP 200 within 5,000ms window.',
        category: 'Billing Webhooks',
        raw_contact_email: 'finance-ops@fintech-partners.io',
      },
      {
        ticket_id: 'TCK-8893',
        user_prompt: 'Need to rotate our legacy API key sk-live-94a8bc9281ff0092ac91 for user #4812.',
        agent_resolution: 'Navigated to Security -> API Credentials -> Create New Secret Key, followed by invalidation of sk-live-* credentials.',
        category: 'Security',
        raw_contact_email: 'security@cloudscale.net',
      },
      {
        ticket_id: 'TCK-8894',
        user_prompt: 'Billing address update requested for customer SSN reference 451-22-9901 in enterprise tier.',
        agent_resolution: 'Requested signed tax verification form W-9 prior to updating VAT and company registry records.',
        category: 'Compliance',
        raw_contact_email: 'billing-admin@enterpriseco.org',
      },
    ],
    piiFindings: [
      {
        id: 'pii-1',
        type: 'email',
        value: 'david.miller@acme-corp.com',
        masked: '[REDACTED_EMAIL]',
        rowIndex: 0,
        column: 'raw_contact_email',
        severity: 'medium',
      },
      {
        id: 'pii-2',
        type: 'api_key',
        value: 'sk-live-94a8bc9281ff0092ac91',
        masked: '[REDACTED_API_KEY]',
        rowIndex: 2,
        column: 'user_prompt',
        severity: 'high',
      },
      {
        id: 'pii-3',
        type: 'ssn',
        value: '451-22-9901',
        masked: '[REDACTED_SSN]',
        rowIndex: 3,
        column: 'user_prompt',
        severity: 'high',
      },
      {
        id: 'pii-4',
        type: 'ip_address',
        value: '192.168.1.45',
        masked: '[REDACTED_IP]',
        rowIndex: 1,
        column: 'user_prompt',
        severity: 'low',
      },
    ],
    license: {
      detected: true,
      licenseType: 'Apache-2.0',
      isCopyleft: false,
      complianceStatus: 'compliant',
      notes: 'Permissive commercial license. Compatible with commercial LoRA weights distribution.',
    },
    sanitized: false,
  },
  {
    id: 'ds-fin-sentiment-v2',
    name: 'quant_financial_sentiment_sec.csv',
    description: '35,000 parsed 10-K & 8-K risk factors with qualitative macroeconomic tone labels and market beta.',
    format: 'csv',
    rowCount: 35000,
    tokenCount: 9200000,
    sizeBytes: 15400000,
    location: 's3://sparkai-datasets/ds-fin-sentiment-v2/quant_financial_sentiment_sec.csv',
    status: 'prep',
    createdAt: '2026-10-25 09:15:00',
    columns: ['ticker', 'filing_period', 'risk_item', 'sentiment_label', 'analyst_notes'],
    previewRows: [
      {
        ticker: 'NVDA',
        filing_period: 'Q3-2026',
        risk_item: 'Demand for specialized accelerated computing clusters continues to exceed fab capacity allocations.',
        sentiment_label: 'Bullish Expansionary',
        analyst_notes: 'Supply constraints sustained into next fiscal year; pricing elasticity intact.',
      },
      {
        ticker: 'AAPL',
        filing_period: 'Q3-2026',
        risk_item: 'Geopolitical tariff revisions may impact supply chain packaging in Southeast Asian assembly hubs.',
        sentiment_label: 'Moderate Headwind',
        analyst_notes: 'Diversification to Indian fabrication mitigating direct import tariffs.',
      },
      {
        ticker: 'MSFT',
        filing_period: 'Q2-2026',
        risk_item: 'Capital expenditures in hyperscaler data center cooling and nuclear energy PPA agreements increased by 28%.',
        sentiment_label: 'Strategic Investment',
        analyst_notes: 'Long term recurring Cloud margins projected to expand post amortized depreciation.',
      },
    ],
    piiFindings: [],
    license: {
      detected: true,
      licenseType: 'Public Domain (SEC EDGAR)',
      isCopyleft: false,
      complianceStatus: 'compliant',
      notes: 'Public regulatory filings. Free of commercial copyright encumbrances.',
    },
    sanitized: true,
  },
  {
    id: 'ds-code-security-v3',
    name: 'devops_security_patch_reviews.jsonl',
    description: '8,200 git commits and CVE vulnerability patches across Kubernetes, Envoy, and Linux kernel drivers.',
    format: 'jsonl',
    rowCount: 8200,
    tokenCount: 6100000,
    sizeBytes: 11200000,
    location: 's3://sparkai-datasets/ds-code-security-v3/devops_security_patch_reviews.jsonl',
    status: 'validating',
    createdAt: '2026-10-26 18:40:00',
    columns: ['cve_id', 'vulnerable_code', 'patched_diff', 'severity', 'upstream_license'],
    previewRows: [
      {
        cve_id: 'CVE-2026-2819',
        vulnerable_code: 'char *buf = malloc(len); memcpy(buf, user_input, len); // missing null byte clamp',
        patched_diff: 'size_t safe_len = strnlen(user_input, MAX_BOUND); char *buf = calloc(safe_len + 1, 1);',
        severity: 'CRITICAL (9.4)',
        upstream_license: 'GPL-3.0-only',
      },
      {
        cve_id: 'CVE-2026-3104',
        vulnerable_code: 'if (req.headers["Authorization"].startsWith("Bearer")) bypass_mfa_check();',
        patched_diff: 'verify_jwt_claim(req.headers["Authorization"], REQUIRED_SCOPE_MFA);',
        severity: 'HIGH (8.1)',
        upstream_license: 'MIT',
      },
    ],
    piiFindings: [
      {
        id: 'pii-sec-1',
        type: 'api_key',
        value: 'ghp_4919028aBcDeFgHiJkLmNoPqRsTuVwXyZ0',
        masked: '[REDACTED_PAT]',
        rowIndex: 0,
        column: 'vulnerable_code',
        severity: 'high',
      },
    ],
    license: {
      detected: true,
      licenseType: 'GPL-3.0-only',
      isCopyleft: true,
      complianceStatus: 'warning',
      notes: 'Strong copyleft detected in upstream drivers. Model weights derived from this dataset may inherit reciprocal license requirements.',
    },
    sanitized: false,
  },
];

// Helper to run live PII scan on raw text or rows
export function scanDataForPII(content: string): PIIDetection[] {
  const detections: PIIDetection[] = [];
  let idCounter = 1;

  // 1. Email Regex
  const emailRegex = /\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b/g;
  let match;
  while ((match = emailRegex.exec(content)) !== null) {
    detections.push({
      id: `pii-live-${idCounter++}`,
      type: 'email',
      value: match[0],
      masked: '[REDACTED_EMAIL]',
      rowIndex: 1,
      column: 'payload',
      severity: 'medium',
    });
  }

  // 2. SSN Regex
  const ssnRegex = /\b\d{3}-\d{2}-\d{4}\b/g;
  while ((match = ssnRegex.exec(content)) !== null) {
    detections.push({
      id: `pii-live-${idCounter++}`,
      type: 'ssn',
      value: match[0],
      masked: '[REDACTED_SSN]',
      rowIndex: 1,
      column: 'payload',
      severity: 'high',
    });
  }

  // 3. API Key / Secret Token Regex
  const apiKeyRegex = /\b(?:sk-[a-zA-Z0-9]{20,}|ghp_[a-zA-Z0-9]{20,}|AKIA[0-9A-Z]{16})\b/g;
  while ((match = apiKeyRegex.exec(content)) !== null) {
    detections.push({
      id: `pii-live-${idCounter++}`,
      type: 'api_key',
      value: match[0],
      masked: '[REDACTED_KEY]',
      rowIndex: 1,
      column: 'payload',
      severity: 'high',
    });
  }

  // 4. IP Address Regex
  const ipRegex = /\b(?:(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.){3}(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\b/g;
  while ((match = ipRegex.exec(content)) !== null) {
    if (match[0] !== '0.0.0.0' && match[0] !== '127.0.0.1') {
      detections.push({
        id: `pii-live-${idCounter++}`,
        type: 'ip_address',
        value: match[0],
        masked: '[REDACTED_IP]',
        rowIndex: 1,
        column: 'payload',
        severity: 'low',
      });
    }
  }

  return detections;
}

// Helper to scan for licenses
export function scanLicense(content: string): LicenseDetection {
  const lower = content.toLowerCase();
  if (lower.includes('gpl-3.0') || lower.includes('general public license v3') || lower.includes('gnu')) {
    return {
      detected: true,
      licenseType: 'GPL-3.0 (Copyleft)',
      isCopyleft: true,
      complianceStatus: 'warning',
      notes: 'Copyleft detected. Ensure compliance with commercial derivative distribution requirements.',
    };
  }
  if (lower.includes('apache') || lower.includes('apache 2.0')) {
    return {
      detected: true,
      licenseType: 'Apache-2.0',
      isCopyleft: false,
      complianceStatus: 'compliant',
      notes: 'Permissive commercial license with patent grant.',
    };
  }
  if (lower.includes('mit license') || lower.includes('mit')) {
    return {
      detected: true,
      licenseType: 'MIT',
      isCopyleft: false,
      complianceStatus: 'compliant',
      notes: 'Standard permissive open-source license.',
    };
  }
  return {
    detected: true,
    licenseType: 'Commercial Proprietary Dataset',
    isCopyleft: false,
    complianceStatus: 'compliant',
    notes: 'Internal enterprise dataset. Fully authorized for private weights training.',
  };
}
