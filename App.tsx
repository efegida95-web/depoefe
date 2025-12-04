
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { StorageService } from './services/storage';
import { Product, Customer, Sale, BusinessSettings, DEFAULT_SETTINGS, Quote, Expense } from './types';
import { SalesReceipt } from './components/SalesReceipt';
import { Settings } from './components/Settings';
import { Reports } from './components/Reports';
import { QuotesModule } from './components/QuotesModule';
import { ExpenseModule } from './components/ExpenseModule';
import { SideMenu } from './components/SideMenu';
import { Dashboard } from './components/Dashboard';
import { Button } from './components/UIComponents';
import { ExportService } from './services/export';
import { PrinterService } from './services/printer';

const App: React.FC = () => {
  // Global State
  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [salesHistory, setSalesHistory] = useState<Sale[]>([]);
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [settings, setSettings] = useState<BusinessSettings>(DEFAULT_SETTINGS);

  // Printer State
  const [isPrinterConnected, setIsPrinterConnected] = useState(false);

  // PWA State
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [showInstallBtn, setShowInstallBtn] = useState(false);

  // Navigation State - Full Screen Views
  const [currentView, setCurrentView] = useState<'dashboard' | 'sales' | 'purchase' | 'return' | 'expenses' | 'products' | 'customers' | 'reports' | 'quotes' | 'settings'>('dashboard');
  
  // Edit/Convert State
  const [saleToEdit, setSaleToEdit] = useState<Sale | null>(null);
  const [quoteToConvert, setQuoteToConvert] = useState<Quote | null>(null);

  // Side Menu Control from Dashboard
  const sideMenuRef = useRef<{ openModule: (module: 'MAIN' | 'RECEIPT' | 'REMINDERS' | 'INFO' | 'FILES' | 'CALC') => void } | null>(null);

  // Scroll State for Header
  const [isScrolled, setIsScrolled] = useState(false);

  // Initial Load (Async)
  useEffect(() => {
    const loadData = async () => {
        try {
            const [loadedProducts, loadedCustomers, loadedSales, loadedQuotes, loadedExpenses, loadedSettings] = await Promise.all([
                StorageService.getProducts(),
                StorageService.getCustomers(),
                StorageService.getSales(),
                StorageService.getQuotes(),
                StorageService.getExpenses(),
                StorageService.getSettings()
            ]);
            setProducts(loadedProducts);
            setCustomers(loadedCustomers);
            setSalesHistory(loadedSales);
            setQuotes(loadedQuotes);
            setExpenses(loadedExpenses);
            setSettings(loadedSettings);
        } catch (error) {
            console.error("Failed to load data", error);
        }
    };
    loadData();

    // PWA Install Prompt Listener
    const handler = (e: any) => {
        e.preventDefault();
        setDeferredPrompt(e);
        setShowInstallBtn(true);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  // 7. YENİLİK: Scroll Listener for Dynamic Header
  useEffect(() => {
      const handleScroll = (e: Event) => {
          const target = e.target as HTMLElement;
          setIsScrolled(target.scrollTop > 10);
      };
      
      const main = document.querySelector('main');
      if(main) main.addEventListener('scroll', handleScroll);
      return () => main?.removeEventListener('scroll', handleScroll);
  });

  // Clear edit state when navigating away from sales views
  useEffect(() => {
    if (!['sales', 'purchase', 'return'].includes(currentView)) {
        setSaleToEdit(null);
        setQuoteToConvert(null);
    }
  }, [currentView]);

  const handleInstallClick = async () => {
      if (!deferredPrompt) return;
      deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
          setShowInstallBtn(false);
      }
      setDeferredPrompt(null);
  };

  // Printer Functions
  const connectPrinter = async () => {
      try {
          await PrinterService.connect();
          setIsPrinterConnected(true);
          return true;
      } catch (e) {
          console.error(e);
          setIsPrinterConnected(false);
          return false;
      }
  };

  const disconnectPrinter = () => {
      PrinterService.disconnect();
      setIsPrinterConnected(false);
  };

  const printViaBluetooth = async (sale: Sale) => {
      if (isPrinterConnected) {
          try {
            await PrinterService.printReceipt(sale, settings);
            return true;
          } catch(e) {
             alert('Yazdırma hatası: ' + e);
             return false;
          }
      } else {
          alert('Yazıcı bağlı değil!');
          return false;
      }
  };

  // Async Updates
  const updateProducts = async (newProducts: Product[]) => {
    setProducts(newProducts);
    await StorageService.saveProducts(newProducts);
  };

  const updateCustomers = async (newCustomers: Customer[]) => {
    setCustomers(newCustomers);
    await StorageService.saveCustomers(newCustomers);
  };

  const saveSale = async (newSale: Sale) => {
    const updatedSales = [...salesHistory, newSale];
    setSalesHistory(updatedSales);
    await StorageService.saveSales(updatedSales);
    
    // Update Stock based on Transaction Type
    const updatedProducts = products.map(p => {
        const item = newSale.items.find(i => i.productName === p.name);
        if(item) {
            if (newSale.type === 'PURCHASE' || newSale.type === 'RETURN') {
                return { ...p, stock: p.stock + item.quantity }; // Increase Stock
            } else {
                return { ...p, stock: p.stock - item.quantity }; // Decrease Stock (Sale)
            }
        }
        return p;
    });
    updateProducts(updatedProducts);

    // If this sale came from a Quote, update the Quote status
    if (quoteToConvert) {
        const updatedQuotes = quotes.map(q => q.id === quoteToConvert.id ? { ...q, status: 'CONVERTED' as const } : q);
        setQuotes(updatedQuotes);
        await StorageService.saveQuotes(updatedQuotes);
        setQuoteToConvert(null);
    }
  };

  // Safe Update Logic (Non-destructive until save)
  const handleUpdateSale = async (updatedSale: Sale, originalId: string) => {
    const originalSale = salesHistory.find(s => s.id === originalId);
    if (!originalSale) return;

    // 1. Revert Old Stock Changes
    let currentProducts = [...products];
    // Re-map to ensure we have latest state
    
    // Revert original impact
    originalSale.items.forEach(item => {
        const productIndex = currentProducts.findIndex(p => p.name === item.productName);
        if (productIndex > -1) {
            const product = currentProducts[productIndex];
            // If it was PURCHASE/RETURN, it added stock -> so subtract to revert
            // If it was SALE, it removed stock -> so add to revert
            const change = (originalSale.type === 'PURCHASE' || originalSale.type === 'RETURN') ? -item.quantity : item.quantity;
            currentProducts[productIndex] = { ...product, stock: product.stock + change };
        }
    });

    // 2. Apply New Stock Changes
    updatedSale.items.forEach(item => {
        const productIndex = currentProducts.findIndex(p => p.name === item.productName);
        if (productIndex > -1) {
            const product = currentProducts[productIndex];
            // If PURCHASE/RETURN -> add stock
            // If SALE -> remove stock
            const change = (updatedSale.type === 'PURCHASE' || updatedSale.type === 'RETURN') ? item.quantity : -item.quantity;
            currentProducts[productIndex] = { ...product, stock: product.stock + change };
        }
    });

    // 3. Save Products
    await updateProducts(currentProducts);

    // 4. Update Sales History
    const updatedHistory = salesHistory.map(s => s.id === originalId ? updatedSale : s);
    setSalesHistory(updatedHistory);
    await StorageService.saveSales(updatedHistory);

    setSaleToEdit(null);
  };

  const saveQuote = async (newQuote: Quote) => {
    const updatedQuotes = [...quotes, newQuote];
    setQuotes(updatedQuotes);
    await StorageService.saveQuotes(updatedQuotes);
  };

  const saveExpense = async (newExpense: Expense) => {
      const updatedExpenses = [...expenses, newExpense];
      setExpenses(updatedExpenses);
      await StorageService.saveExpenses(updatedExpenses);
  };

  const deleteExpense = async (id: string) => {
      if(!confirm("Bu gider kaydını silmek istediğinize emin misiniz?")) return;
      const updatedExpenses = expenses.filter(e => e.id !== id);
      setExpenses(updatedExpenses);
      await StorageService.saveExpenses(updatedExpenses);
  };

  const handleDeleteQuote = async (id: string) => {
      if(!confirm("Bu siparişi silmek istediğinize emin misiniz?")) return;
      const updatedQuotes = quotes.filter(q => q.id !== id);
      setQuotes(updatedQuotes);
      await StorageService.saveQuotes(updatedQuotes);
  };

  const handleUpdateQuoteStatus = async (id: string, status: 'PENDING' | 'CANCELLED') => {
      const updatedQuotes = quotes.map(q => q.id === id ? { ...q, status } : q);
      setQuotes(updatedQuotes);
      await StorageService.saveQuotes(updatedQuotes);
  };

  const handleConvertQuote = (quote: Quote) => {
      setQuoteToConvert(quote);
      setCurrentView('sales');
  };

  const updateSettings = async (newSettings: BusinessSettings) => {
      setSettings(newSettings);
      await StorageService.saveSettings(newSettings);
  };

  const handleDeleteSale = async (id: string) => {
      if(!confirm("İşlemi silmek ve stokları iade etmek istiyor musunuz?")) return;

      const saleToDelete = salesHistory.find(s => s.id === id);
      if(saleToDelete) {
          // Restore Stock (Inverse Logic)
          const updatedProducts = products.map(p => {
              const item = saleToDelete.items.find(i => i.productName === p.name);
              if(item) {
                  if (saleToDelete.type === 'PURCHASE' || saleToDelete.type === 'RETURN') {
                      return { ...p, stock: p.stock - item.quantity }; // Decrease Stock back
                  } else {
                      return { ...p, stock: p.stock + item.quantity }; // Increase Stock back
                  }
              }
              return p;
          });
          await updateProducts(updatedProducts);
      }

      const updatedSales = salesHistory.filter(s => s.id !== id);
      setSalesHistory(updatedSales);
      await StorageService.saveSales(updatedSales);
  };

  const handleEditSale = (sale: Sale) => {
      // Non-destructive edit entry
      setSaleToEdit(sale);
      if (sale.type === 'PURCHASE') setCurrentView('purchase');
      else if (sale.type === 'RETURN') setCurrentView('return');
      else setCurrentView('sales');
  };

  const handleRestoreBackup = async (file: File) => {
      if(!window.JSZip) return;
      try {
          const zip = await window.JSZip.loadAsync(file);
          const productsFile = await zip.file("EFE_GIDA_YEDEK/products.json")?.async("string");
          const customersFile = await zip.file("EFE_GIDA_YEDEK/customers.json")?.async("string");
          const salesFile = await zip.file("EFE_GIDA_YEDEK/sales.json")?.async("string");
          const settingsFile = await zip.file("EFE_GIDA_YEDEK/settings.json")?.async("string");

          if(productsFile) await updateProducts(JSON.parse(productsFile));
          if(customersFile) await updateCustomers(JSON.parse(customersFile));
          if(salesFile) {
              const sales = JSON.parse(salesFile);
              setSalesHistory(sales);
              await StorageService.saveSales(sales);
          }
          if(settingsFile) await updateSettings(JSON.parse(settingsFile));
          
          alert('Yedek başarıyla geri yüklendi!');
      } catch (e) {
          alert('Yedek yüklenirken hata oluştu.');
          console.error(e);
      }
  };

  const handleCancelEdit = () => {
      setSaleToEdit(null);
      // Stay on view but clear edit mode
  };

  // Helper to render title for headers
  const getViewTitle = () => {
      switch(currentView) {
          case 'dashboard': return settings.name;
          case 'reports': return 'Raporlar';
          case 'products': return 'Ürün Yönetimi';
          case 'customers': return 'Müşteri Yönetimi';
          case 'quotes': return 'Siparişler';
          case 'settings': return 'Genel Ayarlar';
          case 'expenses': return 'Gider Yönetimi';
          default: return '';
      }
  }

  // --- DYNAMIC BORDER COLOR LOGIC ---
  const getBorderColor = useMemo(() => {
      switch(currentView) {
          case 'dashboard': return 'border-rose-500'; // Red/Rose for Dashboard
          case 'sales': return 'border-orange-500'; // Orange for Sales
          case 'purchase': return 'border-emerald-500'; // Green for Purchase
          case 'return': return 'border-red-600'; // Red for Return
          case 'products': return 'border-blue-600'; // Blue for Products
          case 'customers': return 'border-slate-800'; // Dark for Customers
          case 'settings': return 'border-emerald-600'; // Green for Settings
          case 'reports': return 'border-indigo-600'; // Indigo for Reports
          case 'quotes': return 'border-orange-400'; // Orange for Quotes
          case 'expenses': return 'border-rose-600'; // Rose for Expenses
          default: return 'border-slate-200';
      }
  }, [currentView]);

  // iOS Tab Button Component with Active Colors
  const TabButton = ({ view, label, icon, activeColor }: { view: typeof currentView, label: string, icon: React.ReactNode, activeColor: string }) => (
    <button 
        onClick={() => setCurrentView(view)}
        className={`flex flex-col items-center justify-center w-full pt-2 pb-1 transition-all duration-300 active:scale-90 ${currentView === view ? activeColor : 'text-slate-400 hover:text-slate-500'}`}
    >
        <div className={`transition-transform duration-300 ${currentView === view ? '-translate-y-1' : ''}`}>
            {icon}
        </div>
        <span className={`text-[10px] font-bold mt-0.5 tracking-tight transition-opacity duration-300 ${currentView === view ? 'opacity-100' : 'opacity-70'}`}>{label}</span>
    </button>
  );

  return (
    <div className={`h-screen bg-[#F2F2F7] text-slate-900 font-sans flex flex-col overflow-hidden relative selection:bg-blue-100`}>
      
      {/* SIDE MENU - Added at the top level */}
      {/* We pass a ref to control it from dashboard */}
      <SideMenu settings={settings} onUpdateSettings={updateSettings} ref={sideMenuRef} onNavigate={setCurrentView} />

      {/* Dynamic Header for Non-Sales & Non-Dashboard Views */}
      {currentView !== 'sales' && currentView !== 'purchase' && currentView !== 'return' && currentView !== 'dashboard' && (
        <header className={`bg-white/80 backdrop-blur-xl border-b border-slate-200 z-30 flex-none sticky top-0 transition-shadow duration-300 ${isScrolled ? 'shadow-md' : ''}`}>
            <div className="max-w-7xl mx-auto px-4 h-[50px] flex items-center justify-between">
                <button onClick={() => setCurrentView('dashboard')} className="p-2 text-slate-500 hover:text-slate-800 active:scale-95 transition-transform">
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M15 19l-7-7 7-7" />
                    </svg>
                </button>
                <h1 className="text-[17px] font-black text-slate-900 text-center uppercase tracking-tight">{getViewTitle()}</h1>
                <button onClick={() => setCurrentView('dashboard')} className="p-2 text-slate-500 hover:text-[#007AFF] active:scale-95 transition-transform">
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" viewBox="0 0 20 20" fill="currentColor">
                        <path d="M10.707 2.293a1 1 0 00-1.414 0l-7 7a1 1 0 001.414 1.414L4 10.414V17a1 1 0 001 1h2a1 1 0 001-1v-2a1 1 0 011-1h2a1 1 0 011 1v2a1 1 0 001 1h2a1 1 0 001-1v-6.586l.293.293a1 1 0 001.414-1.414l-7-7z" />
                    </svg>
                </button>
            </div>
        </header>
      )}

      {/* Main Content Area - WRAPPED WITH DYNAMIC BORDER */}
      <main className={`
          flex-1 w-full overflow-hidden flex flex-col 
          ${['sales', 'purchase', 'return'].includes(currentView) ? 'bg-[#F8FAFC]' : 'max-w-7xl mx-auto w-full'}
          border-x-[6px] border-b-[6px] border-t-0 ${getBorderColor} transition-colors duration-500
      `}>
        
        {currentView === 'dashboard' && (
            <Dashboard 
                settings={settings} 
                onNavigate={setCurrentView} 
                onOpenSideModule={(module) => sideMenuRef.current?.openModule(module)}
            />
        )}

        {/* Unified Sales/Purchase/Return View */}
        {(currentView === 'sales' || currentView === 'purchase' || currentView === 'return') && (
             <SalesReceipt 
                key={currentView} // Force remount on view change for clean state
                mode={currentView === 'sales' ? 'SALE' : currentView === 'purchase' ? 'PURCHASE' : 'RETURN'}
                products={products} 
                customers={customers} 
                settings={settings}
                onSaveSale={saveSale}
                onSaveQuote={saveQuote}
                onUpdateSale={handleUpdateSale}
                onCancelEdit={handleCancelEdit}
                onOpenSettings={() => setCurrentView('settings')}
                onHomeClick={() => setCurrentView('dashboard')}
                saleToEdit={saleToEdit}
                quoteToConvert={quoteToConvert}
                isPrinterConnected={isPrinterConnected}
                onPrintViaBluetooth={printViaBluetooth}
             />
        )}

        {currentView === 'expenses' && (
            <ExpenseModule 
                expenses={expenses}
                settings={settings}
                onSaveExpense={saveExpense}
                onDeleteExpense={deleteExpense}
            />
        )}

        {currentView === 'reports' && (
            <div className="h-full overflow-y-auto p-4 pb-24">
                <Reports sales={salesHistory} products={products} />
            </div>
        )}

        {currentView === 'quotes' && (
            <QuotesModule 
                quotes={quotes}
                settings={settings}
                onDeleteQuote={handleDeleteQuote}
                onConvertQuote={handleConvertQuote}
                onUpdateQuoteStatus={handleUpdateQuoteStatus}
            />
        )}

        {currentView === 'products' && (
             <Settings 
                initialTab="products"
                products={products}
                customers={customers}
                settings={settings}
                salesHistory={salesHistory}
                onUpdateProducts={updateProducts}
                onUpdateCustomers={updateCustomers}
                onUpdateSettings={updateSettings}
                onRestoreBackup={handleRestoreBackup}
                onDeleteSale={handleDeleteSale}
                onEditSale={handleEditSale}
                onPrintSale={(sale) => ExportService.printReceipt(sale, settings)}
                hideNavigation={true}
                connectPrinter={connectPrinter}
                disconnectPrinter={disconnectPrinter}
                isPrinterConnected={isPrinterConnected}
             />
        )}

        {currentView === 'customers' && (
             <Settings 
                initialTab="customers"
                products={products}
                customers={customers}
                settings={settings}
                salesHistory={salesHistory}
                onUpdateProducts={updateProducts}
                onUpdateCustomers={updateCustomers}
                onUpdateSettings={updateSettings}
                onRestoreBackup={handleRestoreBackup}
                onDeleteSale={handleDeleteSale}
                onEditSale={handleEditSale}
                onPrintSale={(sale) => ExportService.printReceipt(sale, settings)}
                hideNavigation={true}
                connectPrinter={connectPrinter}
                disconnectPrinter={disconnectPrinter}
                isPrinterConnected={isPrinterConnected}
             />
        )}

        {currentView === 'settings' && (
             <Settings 
                initialTab="general"
                products={products}
                customers={customers}
                settings={settings}
                salesHistory={salesHistory}
                onUpdateProducts={updateProducts}
                onUpdateCustomers={updateCustomers}
                onUpdateSettings={updateSettings}
                onRestoreBackup={handleRestoreBackup}
                onDeleteSale={handleDeleteSale}
                onEditSale={handleEditSale}
                onPrintSale={(sale) => ExportService.printReceipt(sale, settings)}
                connectPrinter={connectPrinter}
                disconnectPrinter={disconnectPrinter}
                isPrinterConnected={isPrinterConnected}
             />
        )}

      </main>
      
      {/* 8. YENİLİK: iOS Style Floating Dock Navigation Bar */}
      <div className="flex-none fixed bottom-4 left-4 right-4 z-50">
           <div className="bg-white/90 backdrop-blur-2xl border border-white/20 shadow-[0_10px_40px_rgba(0,0,0,0.1)] rounded-[2rem] px-2 h-[65px] flex justify-around items-center max-w-lg mx-auto">
               {/* ANA SAYFA - Red */}
               <TabButton 
                    view="dashboard" 
                    label="Ana Sayfa" 
                    activeColor="text-rose-500"
                    icon={<svg xmlns="http://www.w3.org/2000/svg" className="h-[28px] w-[28px]" viewBox="0 0 20 20" fill="currentColor"><path d="M10.707 2.293a1 1 0 00-1.414 0l-7 7a1 1 0 001.414 1.414L4 10.414V17a1 1 0 001 1h2a1 1 0 001-1v-2a1 1 0 011-1h2a1 1 0 011 1v2a1 1 0 001 1h2a1 1 0 001-1v-6.586l.293.293a1 1 0 001.414-1.414l-7-7z" /></svg>} 
               />
               
               {/* SATIŞ - Orange */}
               <TabButton 
                    view="sales" 
                    label="Satış" 
                    activeColor="text-orange-500"
                    icon={<svg xmlns="http://www.w3.org/2000/svg" className="h-[28px] w-[28px]" viewBox="0 0 20 20" fill="currentColor"><path d="M3 1a1 1 0 000 2h1.22l.305 1.222a.997.997 0 00.01.042l1.358 5.43-.893.892C3.74 11.846 4.632 14 6.414 14H15a1 1 0 000-2H6.414l1-1H14a1 1 0 00.894-.553l3-6A1 1 0 0017 3H6.28l-.31-1.243A1 1 0 005 1H3zM16 16.5a1.5 1.5 0 11-3 0 1.5 1.5 0 013 0zM6.5 18a1.5 1.5 0 100-3 1.5 1.5 0 000 3z" /></svg>} 
               />
               
               {/* ÜRÜNLER - Blue */}
               <TabButton 
                    view="products" 
                    label="Ürünler" 
                    activeColor="text-blue-600"
                    icon={<svg xmlns="http://www.w3.org/2000/svg" className="h-[28px] w-[28px]" viewBox="0 0 20 20" fill="currentColor"><path d="M7 3a1 1 0 000 2h6a1 1 0 100-2H7zM4 7a1 1 0 011-1h10a1 1 0 110 2H5a1 1 0 01-1-1zM2 11a2 2 0 012-2h12a2 2 0 012 2v4a2 2 0 01-2 2H4a2 2 0 01-2-2v-4z" /></svg>} 
               />

               {/* MÜŞTERİLER - Slate */}
               <TabButton 
                    view="customers" 
                    label="Müşteriler" 
                    activeColor="text-slate-800"
                    icon={<svg xmlns="http://www.w3.org/2000/svg" className="h-[28px] w-[28px]" viewBox="0 0 20 20" fill="currentColor"><path d="M9 6a3 3 0 11-6 0 3 3 0 016 0zM17 6a3 3 0 11-6 0 3 3 0 016 0zM12.93 17c.046-.327.07-.66.07-1a6.97 6.97 0 00-1.5-4.33A5 5 0 0119 16v1h-6.07zM6 11a5 5 0 015 5v1H1v-1a5 5 0 015-5z" /></svg>} 
               />

               {/* DİĞER (Settings) - Green */}
               <TabButton 
                    view="settings" 
                    label="Diğer" 
                    activeColor="text-emerald-600"
                    icon={<svg xmlns="http://www.w3.org/2000/svg" className="h-[28px] w-[28px]" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M11.49 3.17c-.38-1.56-2.6-1.56-2.98 0a1.532 1.532 0 01-2.286.948c-1.372-.836-2.942.734-2.106 2.106.54.886.061 2.042-.947 2.287-1.561.379-1.561 2.6 0 2.978a1.532 1.532 0 01.947 2.287c-.836 1.372.734 2.942 2.106 2.106a1.532 1.532 0 012.287.947c.379 1.561 2.6 1.561 2.978 0a1.533 1.533 0 012.287-.947c1.372.836 2.942-.734 2.106-2.106a1.533 1.533 0 01.947-2.287c1.561-.379 1.561-2.6 0-2.978a1.532 1.532 0 01-.947-2.287c.836-1.372-.734-2.942-2.106-2.106a1.532 1.532 0 01-2.287-.947zM10 13a3 3 0 100-6 3 3 0 000 6z" clipRule="evenodd" /></svg>} 
               />
           </div>
      </div>
    </div>
  );
};

export default App;
