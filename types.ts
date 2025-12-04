
export interface Product {
  id: string;
  name: string;
  price: number;
  cost: number;
  stock: number;
  category?: string;
  image?: string;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  address: string;
}

export interface SaleItem {
  productId: string;
  productName: string;
  quantity: number;
  price: number;
  cost: number;
  discount?: number;
  total: number;
  note?: string;
}

export type TransactionType = 'SALE' | 'PURCHASE' | 'RETURN';

export interface Sale {
  id: string;
  type?: TransactionType;
  timestamp: string;
  saleDate: string;
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  note: string;
  items: SaleItem[];
  oldBalance: number;
  generalDiscount: number;
  taxRate: number;
  grandTotal: number;
}

export interface Expense {
    id: string;
    title: string;
    amount: number;
    category: string;
    date: string;
    description?: string;
    timestamp: string;
}

export interface PersonalFile {
    id: string;
    name: string;
    type: string; // 'folder' or mime type
    size: number;
    data: string; // Base64 or empty for folder
    timestamp: string;
    isFolder?: boolean; // New: Folder flag
    parentId?: string; // New: Parent folder ID (root is 'root')
}

export type QuoteStatus = 'PENDING' | 'CONVERTED' | 'CANCELLED';

export interface Quote {
    id: string;
    timestamp: string;
    saleDate: string;
    customerName: string;
    customerPhone: string;
    customerAddress: string;
    note: string;
    items: SaleItem[];
    oldBalance: number;
    generalDiscount: number;
    taxRate: number;
    grandTotal: number;
    status: QuoteStatus;
    validUntil?: string;
}

export type ReceiptBlockType = 'logo' | 'header' | 'meta' | 'table' | 'totals' | 'note' | 'footer' | 'iban';

export interface ReceiptBlock {
    id: ReceiptBlockType;
    label: string;
    visible: boolean;
    order: number;
}

export type PaperSize = '80mm' | 'a4' | 'a5';

export interface ThemeSettings {
    primaryColor: string;
    buttonSize: 'normal' | 'large' | 'xl';
    colorSale: string;
    colorExpense: string;
    colorProduct: string;
    colorCustomer: string;
    colorReport: string;
    colorQuote: string;
    colorCollection: string;
}

export interface BusinessSettings {
  name: string;
  phone: string;
  taxNumber: string;
  taxOffice: string;
  address: string;
  email: string;
  logo: string;
  printMainTitle: string;
  printHeaderNote: string;
  printFooterNote: string;
  printIBAN: string;
  paperSize: PaperSize;
  whatsappTemplate: string;
  receiptDesign: ReceiptBlock[];
  theme: ThemeSettings;
  fileProtectionPassword?: string; // New: Password for files
}

export const DEFAULT_RECEIPT_DESIGN: ReceiptBlock[] = [
    { id: 'logo', label: 'Logo', visible: true, order: 0 },
    { id: 'header', label: 'İşletme Bilgileri', visible: true, order: 1 },
    { id: 'meta', label: 'Müşteri & Tarih', visible: true, order: 2 },
    { id: 'table', label: 'Ürün Tablosu', visible: true, order: 3 },
    { id: 'totals', label: 'Toplamlar', visible: true, order: 4 },
    { id: 'note', label: 'Notlar', visible: true, order: 5 },
    { id: 'footer', label: 'Alt Mesaj', visible: true, order: 6 },
    { id: 'iban', label: 'IBAN', visible: true, order: 7 },
];

export const DEFAULT_THEME: ThemeSettings = {
    primaryColor: '#2563eb',
    buttonSize: 'large',
    colorSale: '#2563eb',
    colorExpense: '#e11d48',
    colorProduct: '#9333ea',
    colorCustomer: '#16a34a',
    colorReport: '#4f46e5',
    colorQuote: '#f97316',
    colorCollection: '#0ea5e9'
};

export const DEFAULT_SETTINGS: BusinessSettings = {
  name: "EFE GIDA",
  phone: "0541 678 84 10",
  taxNumber: "",
  taxOffice: "",
  address: "",
  email: "",
  logo: "https://efkanefe.mahaal.online/_next/image?url=https%3A%2F%2Fs3.eu-west-3.amazonaws.com%2Fimages.api.invyad.com%2F2703747%2Foslf5c67db4-b456-4189-97e7-07f28aca82c9.png&w=96&q=75",
  printMainTitle: "SATIŞ MAKBUZU",
  printHeaderNote: "",
  printFooterNote: "TEŞEKKÜR EDERİZ!",
  printIBAN: "",
  paperSize: "80mm",
  whatsappTemplate: "Merhaba {ad},\n\nSatın aldığınız ürün bilgileri:\n\n{urunler}\n\nGENEL TOPLAM: {toplam} TL\n\nTeşekkür ederiz!",
  receiptDesign: DEFAULT_RECEIPT_DESIGN,
  theme: DEFAULT_THEME,
  fileProtectionPassword: ""
};