/* ===================================
   Vendetta UC — Mini App logic
   Deep dark theme, neon emerald accents, smooth animations
   =================================== */

let API_BASE = '';
const tg = window.Telegram.WebApp;

const state = {
    products: [],
    selectedProduct: null,
    customUcAmount: null,
    promoCode: null,
    promoDiscount: 0,
    tipPercent: 0,
    orderData: null,
    currentOrderId: null,
    pollInterval: null,
    search: '',
    tab: 'regular',
    activeGame: 'pubg',
    cart: [],
    paymentData: null,
    customProduct: null,
    purchaseMode: 'id', // 'id' or 'code'
    lastCartOpenTime: 0,
    userStats: { orders: 0, uc_sold: 0 },
};

const els = {};

document.addEventListener('DOMContentLoaded', async () => {
    cacheElements();
    setupEventListeners();
    initTelegramWebApp();

    // Sync user with backend (handles referral from start_param)
    await upsertUser();

    await loadCatalog();
    // Load user stats for main menu
    await loadUserStats();
    // Start at main menu
    showScreen('main-menu-screen');

    // Check for PWA installability
    checkPwaInstall();
});

function cacheElements() {
    // Screens
    els.mainMenuScreen = document.getElementById('main-menu-screen');
    els.catalogScreen = document.getElementById('catalog-screen');
    els.orderScreen = document.getElementById('order-screen');
    els.statusScreen = document.getElementById('status-screen');
    els.paymentScreen = document.getElementById('payment-screen');
    els.profileScreen = document.getElementById('profile-screen');

    // Main menu elements
    els.mainMenuShopBtn = document.getElementById('main-menu-shop-btn');
    els.statOrders = document.getElementById('stat-orders');
    els.statUc = document.getElementById('stat-uc');
    els.statRating = document.getElementById('stat-rating');
    els.featureCards = document.querySelectorAll('.feature-card');

    // Catalog elements
    els.packagesGrid = document.getElementById('packages-grid');
    els.customUcInput = document.getElementById('custom-uc-input');
    els.customPriceDisplay = document.getElementById('custom-price-display');
    els.customAddBtn = document.getElementById('custom-add-btn');
    els.customQty = document.getElementById('custom-qty');
    els.searchInput = document.getElementById('search-input');
    els.tabs = document.querySelectorAll('.tab');
    els.pwaInstallBtn = document.getElementById('pwa-install-btn');

    // Floating Cart Panel
    els.cartPanel = document.getElementById('cart-panel');
    els.cartPanelHandle = document.getElementById('cart-panel-handle');
    els.cartPanelClose = document.getElementById('cart-panel-close');
    els.cartPanelItems = document.getElementById('cart-panel-items');
    els.cartPanelTotal = document.getElementById('cart-panel-total');
    els.cartPanelCheckout = document.getElementById('cart-panel-checkout');
    els.cartPanelCount = document.getElementById('cart-panel-count');

    // Order form elements
    els.orderForm = document.getElementById('order-form');
    els.pubgIdInput = document.getElementById('pubg-id');
    els.pubgIdError = document.getElementById('pubg-id-error');
    els.redeemCodeInput = document.getElementById('redeem-code');
    els.redeemCodeError = document.getElementById('redeem-code-error');
    els.promoCodeInput = document.getElementById('promo-code');
    els.applyPromoBtn = document.getElementById('apply-promo-btn');
    els.promoSuccess = document.getElementById('promo-success');
    els.promoError = document.getElementById('promo-error');
    els.tipButtons = document.querySelectorAll('.tip-btn[data-tip]');
    els.tipCustomInput = document.getElementById('tip');
    els.emailInput = document.getElementById('email');
    els.submitOrderBtn = document.getElementById('submit-order-btn');

    els.summaryPackage = document.getElementById('summary-package');
    els.summaryIdLabel = document.getElementById('summary-id-label');
    els.summaryIdValue = document.getElementById('summary-id-value');
    els.summaryBase = document.getElementById('summary-base');
    els.summaryTip = document.getElementById('summary-tip');
    els.summaryTotal = document.getElementById('summary-total');
    els.promoRow = document.getElementById('promo-row');
    els.promoCodeDisplay = document.getElementById('promo-code-display');
    els.summaryPromo = document.getElementById('summary-promo');
    els.tipPercentDisplay = document.getElementById('tip-percent');

    // Purchase toggle
    els.toggleId = document.getElementById('toggle-id');
    els.toggleCode = document.getElementById('toggle-code');
    els.idFields = document.getElementById('id-fields');
    els.codeFields = document.getElementById('code-fields');

    // Payment screen elements - Step 1: Methods
    els.paymentOrderId = document.getElementById('payment-order-id');
    els.paymentOrderDetails = document.getElementById('payment-order-details');
    els.paymentTotalAmount = document.getElementById('payment-total-amount');
    els.paymentMethodsSelect = document.getElementById('payment-methods-select');
    els.paymentPromoBtn = document.getElementById('payment-promo-btn');
    els.paymentBackBtn = document.getElementById('payment-back-btn');
    els.paymentPromoSection = document.getElementById('payment-promo-section');
    els.paymentPromoInput = document.getElementById('payment-promo-input');
    els.paymentPromoApply = document.getElementById('payment-promo-apply');
    els.paymentPromoSuccess = document.getElementById('payment-promo-success');
    els.paymentPromoError = document.getElementById('payment-promo-error');
    els.paymentStepMethods = document.getElementById('payment-step-methods');
    els.paymentStepVerify = document.getElementById('payment-step-verify');

    // Payment screen elements - Step 2: Verify
    els.verifyOrderId = document.getElementById('verify-order-id');
    els.verifyPubgId = document.getElementById('verify-pubg-id');
    els.verifyNickname = document.getElementById('verify-nickname');
    els.verifyPurchase = document.getElementById('verify-purchase');
    els.verifyTotal = document.getElementById('verify-total');
    els.verifyPayBtn = document.getElementById('verify-pay-btn');
    els.verifyCheckBtn = document.getElementById('verify-check-btn');
    els.verifyBackBtn = document.getElementById('verify-back-btn');
    els.verifyPayAmount = document.getElementById('verify-pay-amount');

    // Profile screen elements
    els.profileName = document.getElementById('profile-name');
    els.profileId = document.getElementById('profile-id');
    els.referralLink = document.getElementById('referral-link');
    els.copyReferralBtn = document.getElementById('copy-referral-btn');
    els.referralCount = document.getElementById('referral-count');
    els.referralEarnings = document.getElementById('referral-earnings');
    els.orderHistory = document.getElementById('order-history');

    // Status screen
    els.statusIcon = document.getElementById('status-icon');
    els.statusTitle = document.getElementById('status-title');
    els.statusDescription = document.getElementById('status-description');
    els.detailOrderId = document.getElementById('detail-order-id');
    els.detailIdLabel = document.getElementById('detail-id-label');
    els.detailIdValue = document.getElementById('detail-id-value');
    els.detailUc = document.getElementById('detail-uc');
    els.detailAmount = document.getElementById('detail-amount');
    els.detailProvider = document.getElementById('detail-provider');
    els.payBtn = document.getElementById('pay-btn');
    els.copyIdBtn = document.getElementById('copy-id-btn');
    els.timePending = document.getElementById('time-pending');
    els.timePaid = document.getElementById('time-paid');
    els.timeDelivering = document.getElementById('time-delivering');
    els.timeDelivered = document.getElementById('time-delivered');

    els.orderSubtitle = document.getElementById('order-subtitle');
    els.statusSubtitle = document.getElementById('status-subtitle');

    // Bottom nav
    els.navButtons = document.querySelectorAll('.nav-btn');

    // Stepper buttons
    els.stepperButtons = document.querySelectorAll('.stepper-btn');
}

function setupEventListeners() {
    // Custom UC input with live price calculation
    if (els.customUcInput) {
        els.customUcInput.addEventListener('input', handleCustomUcInput);
    }
    if (els.customAddBtn) {
        els.customAddBtn.addEventListener('click', () => addCustomPackageToCart());
    }

    // Package cards - using event delegation for steppers
    if (els.packagesGrid) {
        els.packagesGrid.addEventListener('click', (e) => handlePackageCardClick(e));
    }

    // Search back button
    const searchBackBtn = document.querySelector('.search-back');
    if (searchBackBtn) {
        searchBackBtn.addEventListener('click', () => {
            showScreen('catalog-screen');
            if (els.searchInput) els.searchInput.value = '';
            state.search = '';
            renderPackages();
        });
    }

    // Search
    if (els.searchInput) {
        els.searchInput.addEventListener('input', (e) => {
            state.search = e.target.value.trim().toLowerCase();
            renderPackages();
        });
    }

    // Tabs
    els.tabs.forEach(tab => {
        tab.addEventListener('click', () => {
            state.tab = tab.dataset.tab;
            els.tabs.forEach(t => t.classList.toggle('active', t === tab));
            renderPackages();
        });
    });

    // Floating Cart Panel
    if (els.cartPanelHandle) {
        els.cartPanelHandle.addEventListener('click', toggleCartPanel);
    }
    if (els.cartPanelClose) {
        els.cartPanelClose.addEventListener('click', closeCartPanel);
    }
    if (els.cartPanelCheckout) {
        els.cartPanelCheckout.addEventListener('click', () => {
            closeCartPanel();
            showOrderScreen();
        });
    }

    // Close cart panel when clicking outside
    document.addEventListener('click', (e) => {
        if (els.cartPanel && els.cartPanel.classList.contains('open')) {
            if (!els.cartPanel.contains(e.target) && e.target !== els.cartPanelHandle) {
                closeCartPanel();
            }
        }
    });

    // Main menu
    if (els.mainMenuShopBtn) {
        els.mainMenuShopBtn.addEventListener('click', () => {
            showScreen('catalog-screen');
            els.navButtons.forEach(b => b.classList.toggle('active', b.dataset.screen === 'catalog'));
        });
    }
    if (els.featureCards) {
        els.featureCards.forEach(card => {
            card.addEventListener('click', () => {
                const screen = card.dataset.screen;
                if (screen === 'support') {
                    showToast('Для поддержки напишите: @support_username', 'info');
                } else {
                    showScreen(screen);
                    if (screen === 'profile-screen') showProfileScreen();
                    els.navButtons.forEach(b => b.classList.toggle('active', b.dataset.screen === screen.replace('-screen', '')));
                }
            });
        });
    }

    // Bottom nav
    els.navButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            const screen = btn.dataset.screen;
            if (screen === 'catalog') {
                showScreen('catalog-screen');
            } else if (screen === 'profile') {
                showProfileScreen();
            }
            els.navButtons.forEach(b => b.classList.toggle('active', b === btn));
        });
    });

    // Purchase toggle (Buy by ID / Buy by Code)
    if (els.toggleId) {
        els.toggleId.addEventListener('click', () => setPurchaseMode('id'));
    }
    if (els.toggleCode) {
        els.toggleCode.addEventListener('click', () => setPurchaseMode('code'));
    }

    // Order form
    if (els.pubgIdInput) {
        els.pubgIdInput.addEventListener('input', validatePubgId);
        els.pubgIdInput.addEventListener('blur', validatePubgId);
    }
    if (els.redeemCodeInput) {
        els.redeemCodeInput.addEventListener('input', validateRedeemCode);
        els.redeemCodeInput.addEventListener('blur', validateRedeemCode);
    }

    if (els.applyPromoBtn) {
        els.applyPromoBtn.addEventListener('click', applyPromoCode);
    }
    if (els.promoCodeInput) {
        els.promoCodeInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') applyPromoCode();
        });
    }

    els.tipButtons.forEach(btn => {
        btn.addEventListener('click', () => selectTipPercent(parseInt(btn.dataset.tip, 10)));
    });
    if (els.tipCustomInput) {
        els.tipCustomInput.addEventListener('input', (e) => {
            const val = parseInt(e.target.value, 10);
            if (!isNaN(val) && val >= 0 && val <= 100) selectTipPercent(val);
        });
    }

    if (els.orderForm) {
        els.orderForm.addEventListener('submit', handleOrderSubmit);
    }

    // Payment screen - Step 1: Payment methods
    if (els.paymentBackBtn) {
        els.paymentBackBtn.addEventListener('click', () => {
            closeCartPanel();
            showScreen('order-screen');
        });
    }

    if (els.paymentPromoBtn) {
        els.paymentPromoBtn.addEventListener('click', () => {
            els.paymentPromoSection.classList.remove('hidden');
            els.paymentPromoInput.focus();
        });
    }

    if (els.paymentPromoApply) {
        els.paymentPromoApply.addEventListener('click', applyPaymentPromoCode);
    }
    if (els.paymentPromoInput) {
        els.paymentPromoInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') applyPaymentPromoCode();
        });
    }

    // Payment screen - Step 2: Verify
    if (els.verifyPayBtn) {
        els.verifyPayBtn.addEventListener('click', () => {
            if (state.orderData?.payment_url) tg.openLink(state.orderData.payment_url);
        });
    }

    if (els.verifyCheckBtn) {
        els.verifyCheckBtn.addEventListener('click', checkPaymentStatus);
    }

    if (els.verifyBackBtn) {
        els.verifyBackBtn.addEventListener('click', () => {
            showScreen('catalog-screen');
        });
    }

    // Status screen
    if (els.payBtn) {
        els.payBtn.addEventListener('click', () => {
            if (state.orderData?.payment_url) tg.openLink(state.orderData.payment_url);
        });
    }
    if (els.copyIdBtn) {
        els.copyIdBtn.addEventListener('click', copyOrderId);
    }

    // Profile screen
    if (els.copyReferralBtn) {
        els.copyReferralBtn.addEventListener('click', copyReferralLink);
    }

    // PWA Install
    if (els.pwaInstallBtn) {
        els.pwaInstallBtn.addEventListener('click', promptPwaInstall);
    }

    // Handle stepper buttons globally (for both catalog and cart panel)
    document.addEventListener('click', (e) => {
        const stepperBtn = e.target.closest('.stepper-btn');
        if (stepperBtn) {
            const target = stepperBtn.dataset.target;
            const action = stepperBtn.classList.contains('stepper-increase') ? 'increase' : 'decrease';
            handleStepperClick(target, action);
        }
    });

    // Cart panel item quantity buttons
    document.addEventListener('click', (e) => {
        const btn = e.target.closest('.cart-panel-qty-btn');
        if (btn) {
            const index = parseInt(btn.dataset.index, 10);
            const action = btn.dataset.action;
            updateCartPanelQuantity(index, action === 'increase' ? 1 : -1);
        }
    });

    // Cart panel item remove buttons
    document.addEventListener('click', (e) => {
        const btn = e.target.closest('.cart-panel-item-remove');
        if (btn) {
            const index = parseInt(btn.dataset.index, 10);
            removeFromCart(index);
        }
    });
}

function initTelegramWebApp() {
    try {
        tg.expand();
        tg.setHeaderColor('#0B0F0D');
        tg.setBackgroundColor('#0B0F0D');
    } catch (e) { /* not in Telegram */ }
    if (tg.initData) window.tgInitData = tg.initData;

    // Handle referral from start_param (deep link ?startapp=ref_123)
    if (tg.initDataUnsafe?.start_param) {
        window.referrerParam = tg.initDataUnsafe.start_param;
    }

    API_BASE = window.location.origin.includes('localhost')
        ? 'http://localhost:8000'
        : window.location.origin;

    try { tg.ready(); } catch (e) { /* ignore */ }
}

async function upsertUser() {
    const userId = getUserId();
    if (!userId) return;

    const userData = {
        id: userId,
        username: tg.initDataUnsafe?.user?.username,
        first_name: tg.initDataUnsafe?.user?.first_name,
        last_name: tg.initDataUnsafe?.user?.last_name,
        language_code: tg.initDataUnsafe?.user?.language_code,
    };

    // Include referrer if from deep link
    if (window.referrerParam && window.referrerParam.startsWith('ref_')) {
        const refId = parseInt(window.referrerParam.slice(4), 10);
        if (refId && refId !== userId) {
            userData.referrer_id = refId;
        }
    }

    try {
        const baseUrl = API_BASE.replace('/app', '');
        await fetch(`${baseUrl}/api/users/upsert`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-Admin-Secret': window.tgInitData || ''
            },
            body: JSON.stringify(userData)
        });
    } catch (e) {
        console.warn('User sync failed:', e);
    }
}

async function loadUserStats() {
    const userId = getUserId();
    if (!userId) return;

    try {
        const baseUrl = API_BASE.replace('/app', '');
        const response = await fetch(`${baseUrl}/api/orders/user/${userId}`, {
            headers: { 'X-Admin-Secret': window.tgInitData || '' }
        });

        if (!response.ok) return;

        const orders = await response.json();
        state.userStats.orders = orders.filter(o => o.status === 'delivered').length;
        state.userStats.uc_sold = orders.reduce((sum, o) => sum + (o.quantity || 0), 0);

        // Update main menu stats
        if (els.statOrders) els.statOrders.textContent = state.userStats.orders;
        if (els.statUc) els.statUc.textContent = state.userStats.uc_sold.toLocaleString();
    } catch (e) {
        console.warn('Failed to load user stats:', e);
    }
}

// Profile screen functions
async function showProfileScreen() {
    showScreen('profile-screen');
    await loadProfileData();
}

async function loadProfileData() {
    const userId = getUserId();
    if (!userId) {
        els.profileName.textContent = 'Не авторизован';
        els.profileId.textContent = 'ID: —';
        return;
    }

    try {
        const baseUrl = API_BASE.replace('/app', '');
        // Fetch user info
        const userResponse = await fetch(`${baseUrl}/api/users/${userId}`, {
            headers: { 'X-Admin-Secret': window.tgInitData || '' }
        });

        if (userResponse.ok) {
            const user = await userResponse.json();
            els.profileName.textContent = user.first_name || user.username || 'Игрок';
            els.profileId.textContent = `ID: ${userId}`;
        } else {
            els.profileName.textContent = 'Игрок';
            els.profileId.textContent = `ID: ${userId}`;
        }

        // Build referral link
        const referralLink = `${window.location.origin}/app?startapp=ref_${userId}`;
        els.referralLink.value = referralLink;

        // Fetch order history
        await loadOrderHistory(userId);

    } catch (error) {
        console.error('Profile load error:', error);
        els.profileName.textContent = 'Ошибка загрузки';
        els.profileId.textContent = `ID: ${userId}`;
    }
}

async function loadOrderHistory(userId) {
    try {
        const baseUrl = API_BASE.replace('/app', '');
        const response = await fetch(`${baseUrl}/api/orders/user/${userId}`, {
            headers: { 'X-Admin-Secret': window.tgInitData || '' }
        });

        if (!response.ok) {
            els.orderHistory.innerHTML = '<div class="loading">Не удалось загрузить заказы</div>';
            return;
        }

        const orders = await response.json();

        if (!orders.length) {
            els.orderHistory.innerHTML = '<div class="loading" style="text-align:center; padding: 40px;">Заказов пока нет</div>';
            return;
        }

        // Update referral stats
        els.referralCount.textContent = orders.filter(o => o.status === 'delivered').length;
        els.referralEarnings.textContent = orders.reduce((sum, o) => sum + (o.profit_amount || 0), 0).toFixed(0);

        els.orderHistory.innerHTML = orders.slice(0, 20).map(order => {
            const statusClass = order.status;
            const statusLabels = {
                'pending': 'Ожидание',
                'paid': 'Оплачен',
                'delivering': 'Выдача',
                'delivered': 'Выдан',
                'failed': 'Ошибка',
                'cancelled': 'Отменён'
            };
            return `
                <div class="order-history-item">
                    <div class="order-history-icon">🎮</div>
                    <div class="order-history-info">
                        <div class="order-history-id">Заказ #${order.id}</div>
                        <div class="order-history-details">
                            <span>${order.quantity} UC</span>
                            <span>${order.total_amount.toFixed(2)} ₴</span>
                            <span>${new Date(order.created_at).toLocaleDateString('ru-RU')}</span>
                        </div>
                    </div>
                    <span class="order-history-status ${statusClass}">${statusLabels[order.status] || order.status}</span>
                </div>
            `;
        }).join('');

    } catch (error) {
        console.error('Order history load error:', error);
        els.orderHistory.innerHTML = '<div class="loading">Ошибка загрузки</div>';
    }
}

function copyReferralLink() {
    if (!els.referralLink) return;
    els.referralLink.select();
    els.referralLink.setSelectionRange(0, 99999);
    navigator.clipboard.writeText(els.referralLink.value).then(() => {
        showToast('Реферальная ссылка скопирована!', 'success');
    }).catch(() => {
        showToast('Не удалось скопировать', 'error');
    });
}

async function loadCatalog() {
    try {
        const response = await fetch(`${API_BASE}/api/catalog`);
        if (!response.ok) throw new Error('Failed to load catalog');
        state.products = await response.json();
        renderPackages();
        updateCustomPackageUI();
    } catch (error) {
        console.error('Catalog load error:', error);
        showToast('Ошибка загрузки каталога', 'error');
        renderDemoCatalog();
    }
}

function renderPackages() {
    if (!els.packagesGrid) return;
    els.packagesGrid.innerHTML = '';

    let products = state.products.filter(p => !p.is_custom);

    if (state.tab === 'promo') {
        products = products.filter(p => p.uc_amount >= 660);
    }

    if (state.search) {
        products = products.filter(p =>
            `${p.name} ${p.uc_amount} ${p.description || ''}`.toLowerCase().includes(state.search)
        );
    }

    if (!products.length) {
        els.packagesGrid.innerHTML = `
            <div class="empty-state" style="grid-column: 1 / -1;">
                <div class="empty-state-icon">🔍</div>
                Ничего не найдено
            </div>`;
        return;
    }

    products.forEach(product => els.packagesGrid.appendChild(createPackageCard(product)));
}

function coinSizeClass(amount) {
    return amount >= 1800 ? 'big' : '';
}

function createPackageCard(product) {
    const card = document.createElement('div');
    card.className = 'package-card';
    card.dataset.productId = product.id;

    const isBonus = product.uc_amount >= 660;
    if (isBonus) card.classList.add('bonus');

    const coinClass = coinSizeClass(product.uc_amount);
    const stackClass = product.uc_amount >= 325 ? 'stack' : '';

    const basePrice = product.price_uah;
    const costUah = product.cost_uah;
    const profitUah = product.profit_uah;
    const marginPercent = costUah > 0 ? ((profitUah / costUah) * 100).toFixed(1) : '—';

    card.innerHTML = `
        <span class="coin-count-badge">${product.uc_amount} UC</span>
        <div class="uc-coin ${coinClass} ${stackClass}">
            <span>UC</span>
        </div>
        <div class="package-info">
            <div class="package-name">${product.name || `${product.uc_amount} UC`}</div>
            <div class="package-desc">${product.description || ''}</div>
        </div>
        <div class="package-price">${formatPrice(basePrice)}<small>₴</small></div>
        <div class="package-stepper" data-target="${product.id}">
            <button class="stepper-btn stepper-decrease" data-target="${product.id}" data-action="decrease" aria-label="Уменьшить">−</button>
            <span class="stepper-value" id="qty-${product.id}">1</span>
            <button class="stepper-btn stepper-increase" data-target="${product.id}" data-action="increase" aria-label="Увеличить">+</button>
        </div>
        <button class="btn btn-primary btn-full package-add" data-product-id="${product.id}" data-name="${product.name || `${product.uc_amount} UC`}" data-price="${basePrice}" data-uc="${product.uc_amount}" data-custom="false" data-cost="${costUah}" data-profit="${profitUah}">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <circle cx="9" cy="21" r="1"></circle>
                <circle cx="20" cy="21" r="1"></circle>
                <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"></path>
            </svg>
            В корзину
        </button>
    `;

    // Add to cart button
    const addBtn = card.querySelector('.package-add');
    addBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const btn = e.currentTarget;
        const productData = {
            product_id: parseInt(btn.dataset.productId, 10),
            name: btn.dataset.name,
            price_uah: parseFloat(btn.dataset.price),
            uc_amount: parseInt(btn.dataset.uc, 10),
            is_custom: btn.dataset.custom === 'true',
            cost_uah: parseFloat(btn.dataset.cost || 0),
            profit_uah: parseFloat(btn.dataset.profit || 0),
        };
        addToCart(productData);
    });

    return card;
}

function formatPrice(value) {
    const n = Number(value) || 0;
    return n % 1 === 0 ? n.toFixed(0) : n.toFixed(2);
}

function updateCustomPackageUI() {
    const product = state.products.find(p => p.is_custom);
    if (!product || !els.customUcInput) return;
    els.customUcInput.min = product.min_uc || 60;
    els.customUcInput.max = product.max_uc || 10000;
    els.customUcInput.placeholder = `${product.min_uc || 60}–${product.max_uc || 10000} UC`;
    state.customProduct = product;
    // Reset custom input
    els.customUcInput.value = '';
    if (els.customPriceDisplay) {
        els.customPriceDisplay.textContent = '— ₴';
    }
    if (els.customQty) {
        els.customQty.textContent = '1';
    }
    if (els.customAddBtn) {
        els.customAddBtn.disabled = true;
    }
}

function handleCustomUcInput(e) {
    const value = parseInt(e.target.value, 10);
    const product = state.customProduct;

    if (!product || isNaN(value)) {
        if (els.customPriceDisplay) els.customPriceDisplay.textContent = '— ₴';
        if (els.customAddBtn) els.customAddBtn.disabled = true;
        return;
    }

    const min = product.min_uc || 60;
    const max = product.max_uc || 10000;

    if (value < min || value > max) {
        if (els.customPriceDisplay) els.customPriceDisplay.textContent = `${min}–${max} UC`;
        if (els.customAddBtn) els.customAddBtn.disabled = true;
        return;
    }

    const pricePerUc = product.price_uah / product.uc_amount;
    if (els.customPriceDisplay) {
        els.customPriceDisplay.textContent = `≈ ${formatPrice(pricePerUc * value)} ₴`;
    }
    if (els.customAddBtn) els.customAddBtn.disabled = false;
    state.customUcAmount = value;
}

function addCustomPackageToCart() {
    if (state.customUcAmount && state.customProduct) {
        const productData = {
            product_id: state.customProduct.id,
            name: `${state.customUcAmount} UC`,
            price_uah: (state.customProduct.price_uah / state.customProduct.uc_amount) * state.customUcAmount,
            uc_amount: state.customUcAmount,
            is_custom: true,
            custom_quantity: state.customUcAmount,
            cost_uah: (state.customProduct.cost_uah / state.customProduct.uc_amount) * state.customUcAmount,
            profit_uah: (state.customProduct.profit_uah / state.customProduct.uc_amount) * state.customUcAmount,
        };
        addToCart(productData);
        // Reset custom input
        els.customUcInput.value = '';
        if (els.customPriceDisplay) els.customPriceDisplay.textContent = '— ₴';
        if (els.customQty) els.customQty.textContent = '1';
        if (els.customAddBtn) els.customAddBtn.disabled = true;
        state.customUcAmount = null;
    }
}

function handleStepperClick(target, action) {
    // Find if it's a product in the catalog or cart panel
    const isCustom = target === 'custom';
    const productId = isCustom ? null : parseInt(target, 10);

    if (isCustom) {
        // Custom package stepper
        const currentQty = parseInt(els.customQty?.textContent || '1', 10);
        const newQty = action === 'increase' ? currentQty + 1 : Math.max(1, currentQty - 1);
        if (els.customQty) els.customQty.textContent = newQty;
        return;
    }

    // For regular products, the stepper is on the product card - just update quantity display
    // The actual cart addition happens when "В корзину" is clicked
    const qtyEl = document.getElementById(`qty-${productId}`);
    if (qtyEl) {
        const currentQty = parseInt(qtyEl.textContent || '1', 10);
        const newQty = action === 'increase' ? currentQty + 1 : Math.max(1, currentQty - 1);
        qtyEl.textContent = newQty;
    }
}

function handlePackageCardClick(e) {
    // Handle clicks on package cards (excluding buttons)
    const card = e.target.closest('.package-card');
    if (!card) return;

    // Let buttons handle their own clicks
    if (e.target.closest('.stepper-btn') || e.target.closest('.package-add')) {
        return;
    }

    const productId = parseInt(card.dataset.productId, 10);
    const product = state.products.find(p => p.id === productId);
    if (!product) return;

    // Select product visually
    document.querySelectorAll('.package-card').forEach(c => {
        c.classList.toggle('selected', parseInt(c.dataset.productId, 10) === productId);
    });

    state.selectedProduct = product;
    state.customUcAmount = null;

    try { tg.HapticFeedback?.impactOccurred?.('light'); } catch (e) { /* ignore */ }

    // Add default quantity (from stepper) to cart
    const qtyEl = document.getElementById(`qty-${productId}`);
    const qty = qtyEl ? parseInt(qtyEl.textContent || '1', 10) : 1;

    const productData = {
        product_id: product.id,
        name: product.name || `${product.uc_amount} UC`,
        price_uah: product.price_uah,
        uc_amount: product.uc_amount,
        is_custom: false,
        cost_uah: product.cost_uah || 0,
        profit_uah: product.profit_uah || 0,
    };

    // Add multiple quantities
    for (let i = 0; i < qty; i++) {
        addToCart(productData);
    }
}

function addToCart(productData) {
    const existing = state.cart.find(item =>
        item.product_id === productData.product_id &&
        item.custom_quantity === productData.custom_quantity
    );

    if (existing) {
        existing.quantity = (existing.quantity || 1) + 1;
    } else {
        state.cart.push({
            ...productData,
            quantity: 1,
        });
    }

    updateCartUI();
    updateCartBadge();
    showToast(`${productData.name} добавлен в корзину`, 'success');
    try { tg.HapticFeedback?.impactOccurred?.('light'); } catch (e) { /* ignore */ }

    // Auto-open cart panel after a short delay (but not too aggressively)
    const now = Date.now();
    if (now - state.lastCartOpenTime > 2000) {
        state.lastCartOpenTime = now;
        setTimeout(() => openCartPanel(), 300);
    }
}

function removeFromCart(index) {
    state.cart.splice(index, 1);
    updateCartUI();
    updateCartBadge();
    updateCartPanelUI();
}

function updateCartQuantity(index, delta) {
    const item = state.cart[index];
    if (!item) return;
    const newQty = (item.quantity || 1) + delta;
    if (newQty < 1) {
        removeFromCart(index);
        return;
    }
    item.quantity = newQty;
    updateCartUI();
    updateCartBadge();
    updateCartPanelUI();
}

function updateCartUI() {
    // This is for the old cart screen (kept for compatibility)
    const isEmpty = state.cart.length === 0;
    const cartItems = document.getElementById('cart-items');
    const cartEmpty = document.getElementById('cart-empty');
    const cartTotalAmount = document.getElementById('cart-total-amount');
    const cartCheckoutBtn = document.getElementById('cart-checkout-btn');

    if (cartItems && cartEmpty && cartTotalAmount && cartCheckoutBtn) {
        cartEmpty.style.display = isEmpty ? 'block' : 'none';
        cartItems.style.display = isEmpty ? 'none' : 'block';
        cartCheckoutBtn.disabled = isEmpty;

        cartItems.innerHTML = '';
        let total = 0;

        state.cart.forEach((item, index) => {
            const itemTotal = item.price_uah * item.quantity;
            total += itemTotal;

            const el = document.createElement('div');
            el.className = 'cart-item';
            el.innerHTML = `
                <div class="cart-item-info">
                    <div class="cart-item-name">${item.name}</div>
                    <div class="cart-item-price">${formatPrice(item.price_uah)} ₴</div>
                </div>
                <div class="cart-item-qty">
                    <button class="qty-btn" data-action="decrease" data-index="${index}">−</button>
                    <span class="qty-value">${item.quantity}</span>
                    <button class="qty-btn" data-action="increase" data-index="${index}">+</button>
                </div>
                <div class="cart-item-total">${formatPrice(itemTotal)} ₴</div>
                <button class="cart-item-remove" data-index="${index}" aria-label="Удалить">×</button>
            `;
            cartItems.appendChild(el);
        });

        cartTotalAmount.textContent = `${formatPrice(total)} ₴`;

        cartItems.querySelectorAll('.qty-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const index = parseInt(e.target.dataset.index, 10);
                const action = e.target.dataset.action;
                updateCartQuantity(index, action === 'increase' ? 1 : -1);
            });
        });
        cartItems.querySelectorAll('.cart-item-remove').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const index = parseInt(e.target.dataset.index, 10);
                removeFromCart(index);
            });
        });
    }

    // Update floating cart panel
    updateCartPanelUI();
}

function updateCartPanelUI() {
    if (!els.cartPanelItems || !els.cartPanelTotal) return;

    const isEmpty = state.cart.length === 0;
    let total = 0;

    if (isEmpty) {
        els.cartPanelItems.innerHTML = `
            <div class="cart-panel-empty">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
                    <circle cx="9" cy="21" r="1"></circle>
                    <circle cx="20" cy="21" r="1"></circle>
                    <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"></path>
                </svg>
                <p>Корзина пуста</p>
            </div>
        `;
        els.cartPanelTotal.textContent = '0 ₴';
        if (els.cartPanelCheckout) els.cartPanelCheckout.disabled = true;
        return;
    }

    els.cartPanelItems.innerHTML = '';
    state.cart.forEach((item, index) => {
        const itemTotal = item.price_uah * item.quantity;
        total += itemTotal;

        const el = document.createElement('div');
        el.className = 'cart-panel-item';
        el.innerHTML = `
            <div class="cart-panel-item-info">
                <div class="cart-panel-item-name">${item.name}</div>
                <div class="cart-panel-item-price">${formatPrice(item.price_uah)} ₴</div>
            </div>
            <div class="cart-panel-item-qty">
                <button class="cart-panel-qty-btn" data-action="decrease" data-index="${index}" aria-label="Уменьшить">−</button>
                <span class="cart-panel-qty-value">${item.quantity}</span>
                <button class="cart-panel-qty-btn" data-action="increase" data-index="${index}" aria-label="Увеличить">+</button>
            </div>
            <div class="cart-panel-item-total">${formatPrice(itemTotal)} ₴</div>
            <button class="cart-panel-item-remove" data-index="${index}" aria-label="Удалить">×</button>
        `;
        els.cartPanelItems.appendChild(el);
    });

    els.cartPanelTotal.textContent = `${formatPrice(total)} ₴`;
    if (els.cartPanelCheckout) els.cartPanelCheckout.disabled = false;
}

function updateCartBadge() {
    const badge = document.getElementById('cart-badge');
    const panelCount = document.getElementById('cart-panel-count');
    const count = state.cart.reduce((sum, item) => sum + (item.quantity || 1), 0);

    if (badge) {
        badge.textContent = count;
        badge.style.display = count > 0 ? 'flex' : 'none';
    }
    if (panelCount) {
        panelCount.textContent = count;
    }
}

function openCartPanel() {
    if (els.cartPanel) {
        els.cartPanel.classList.add('open');
        try { tg.HapticFeedback?.impactOccurred?.('light'); } catch (e) { /* ignore */ }
    }
}

function closeCartPanel() {
    if (els.cartPanel) {
        els.cartPanel.classList.remove('open');
    }
}

function toggleCartPanel() {
    if (els.cartPanel?.classList.contains('open')) {
        closeCartPanel();
    } else {
        openCartPanel();
    }
}

function setPurchaseMode(mode) {
    state.purchaseMode = mode;

    if (els.toggleId && els.toggleCode) {
        els.toggleId.classList.toggle('active', mode === 'id');
        els.toggleCode.classList.toggle('active', mode === 'code');
    }
    if (els.idFields && els.codeFields) {
        els.idFields.classList.toggle('hidden', mode !== 'id');
        els.codeFields.classList.toggle('hidden', mode !== 'code');
    }

    // Update summary label
    if (els.summaryIdLabel) {
        els.summaryIdLabel.textContent = mode === 'id' ? 'PUBG ID' : 'Код пополнения';
    }
    if (els.detailIdLabel) {
        els.detailIdLabel.textContent = mode === 'id' ? 'PUBG ID' : 'Код пополнения';
    }

    // Clear validation states
    if (els.pubgIdInput) {
        clearFieldError(els.pubgIdInput);
        els.pubgIdInput.value = '';
    }
    if (els.redeemCodeInput) {
        clearFieldError(els.redeemCodeInput);
        els.redeemCodeInput.value = '';
    }

    try { tg.HapticFeedback?.impactOccurred?.('light'); } catch (e) { /* ignore */ }
}

function validatePubgId() {
    const value = els.pubgIdInput.value.trim();
    const isValid = /^\d{5,12}$/.test(value);

    if (value === '') {
        clearFieldError(els.pubgIdInput);
        els.pubgIdError.textContent = '';
    } else if (!isValid) {
        setFieldError(els.pubgIdInput, 'PUBG ID должен содержать 5–12 цифр');
    } else {
        setFieldSuccess(els.pubgIdInput);
        els.pubgIdError.textContent = '';
    }

    els.summaryIdValue.textContent = value || '—';
    updateOrderSummary();
    return isValid;
}

function validateRedeemCode() {
    const value = els.redeemCodeInput.value.trim();
    const isValid = value.length >= 8; // Arbitrary minimum length for redeem codes

    if (value === '') {
        clearFieldError(els.redeemCodeInput);
        els.redeemCodeError.textContent = '';
    } else if (!isValid) {
        setFieldError(els.redeemCodeInput, 'Введите корректный код пополнения');
    } else {
        setFieldSuccess(els.redeemCodeInput);
        els.redeemCodeError.textContent = '';
    }

    els.summaryIdValue.textContent = value || '—';
    updateOrderSummary();
    return isValid;
}

function setFieldError(input, message) {
    input.classList.add('error');
    input.classList.remove('success');
    const errorEl = document.getElementById(`${input.id}-error`);
    if (errorEl) errorEl.textContent = message;
}

function setFieldSuccess(input) {
    input.classList.add('success');
    input.classList.remove('error');
}

function clearFieldError(input) {
    input.classList.remove('error', 'success');
    const errorEl = document.getElementById(`${input.id}-error`);
    if (errorEl) errorEl.textContent = '';
}

async function applyPromoCode() {
    const code = els.promoCodeInput.value.trim().toUpperCase();
    if (!code) return;

    els.applyPromoBtn.disabled = true;
    els.applyPromoBtn.textContent = 'Проверка...';

    try {
        // Use first product in cart for promo validation
        const firstProductId = state.cart[0]?.product_id;

        const response = await fetch(`${API_BASE}/api/orders/validate-promo`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ code, product_id: firstProductId })
        });

        if (response.ok) {
            const data = await response.json();
            state.promoCode = code;
            state.promoDiscount = data.discount_amount || 0;
            els.promoCodeInput.classList.add('success');
            els.promoCodeInput.classList.remove('error');
            els.promoSuccess.textContent = `Промокод применён! Скидка: ${formatPrice(data.discount_amount)} ₴`;
            els.promoError.textContent = '';
        } else {
            const error = await response.json();
            throw new Error(error.detail || 'Неверный промокод');
        }
    } catch (error) {
        state.promoCode = null;
        state.promoDiscount = 0;
        els.promoCodeInput.classList.add('error');
        els.promoCodeInput.classList.remove('success');
        els.promoError.textContent = error.message;
        els.promoSuccess.textContent = '';
    } finally {
        els.applyPromoBtn.disabled = false;
        els.applyPromoBtn.textContent = 'Применить';
        updateOrderSummary();
    }
}

function selectTipPercent(percent) {
    state.tipPercent = Math.max(0, Math.min(100, percent));
    els.tipPercentDisplay.textContent = state.tipPercent;

    els.tipButtons.forEach(btn => {
        btn.classList.toggle('active', parseInt(btn.dataset.tip, 10) === state.tipPercent);
    });
    if (els.tipCustomInput) {
        els.tipCustomInput.value = state.tipPercent;
    }

    updateOrderSummary();
}

function updateOrderSummary() {
    if (!state.cart.length) return;

    const basePrice = state.cart.reduce((sum, item) => sum + item.price_uah * item.quantity, 0);
    const tipAmount = basePrice * (state.tipPercent / 100);
    const promoAmount = state.promoDiscount;
    const total = Math.max(0, basePrice + tipAmount - promoAmount);

    els.summaryBase.textContent = `${formatPrice(basePrice)} ₴`;
    els.summaryTip.textContent = `+${formatPrice(tipAmount)} ₴`;
    els.summaryTotal.textContent = `${formatPrice(total)} ₴`;

    if (state.promoCode && promoAmount > 0) {
        els.promoCodeDisplay.textContent = `(${state.promoCode})`;
        els.summaryPromo.textContent = `-${formatPrice(promoAmount)} ₴`;
        els.promoRow.classList.remove('hidden');
    } else {
        els.promoRow.classList.add('hidden');
    }

    // Validate based on purchase mode
    let isValid = false;
    if (state.purchaseMode === 'id') {
        isValid = /^\d{5,12}$/.test(els.pubgIdInput?.value.trim() || '');
    } else {
        isValid = (els.redeemCodeInput?.value.trim().length || 0) >= 8;
    }

    if (els.submitOrderBtn) {
        els.submitOrderBtn.disabled = !isValid || state.cart.length === 0;
    }
}

function getUserId() {
    try {
        return tg.initDataUnsafe?.user?.id || null;
    } catch (e) {
        return null;
    }
}

async function handleOrderSubmit(e) {
    e.preventDefault();

    // Validate based on purchase mode
    let isValid = false;
    if (state.purchaseMode === 'id') {
        isValid = validatePubgId();
        if (!isValid) {
            showToast('Введите корректный PUBG ID', 'error');
            els.pubgIdInput.focus();
            return;
        }
    } else {
        isValid = validateRedeemCode();
        if (!isValid) {
            showToast('Введите корректный код пополнения', 'error');
            els.redeemCodeInput.focus();
            return;
        }
    }

    if (!state.cart.length) {
        showToast('Корзина пуста', 'error');
        return;
    }

    const items = state.cart.map(item => ({
        product_id: item.product_id,
        quantity: item.custom_quantity || item.uc_amount,
    }));

    const basePrice = state.cart.reduce((sum, item) => sum + item.price_uah * item.quantity, 0);

    const orderData = {
        product_id: state.cart[0].product_id,
        pubg_id: state.purchaseMode === 'id'
            ? els.pubgIdInput.value.trim()
            : `CODE:${els.redeemCodeInput.value.trim()}`,
        quantity: state.cart.reduce((sum, item) => sum + item.uc_amount * item.quantity, 0),
        tip: Math.round(basePrice * (state.tipPercent / 100) * 100) / 100,
        promo_code: state.promoCode,
        email: els.emailInput.value.trim() || null,
        user_id: getUserId(),
        items: items,
    };

    els.submitOrderBtn.disabled = true;
    els.submitOrderBtn.innerHTML = `
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="spinning">
            <circle cx="12" cy="12" r="10" stroke-opacity="0.25"></circle>
            <path d="M12 2a10 10 0 0 1 10 10" stroke-opacity="1"></path>
        </svg>
        Создание заказа...
    `;

    try {
        const response = await fetch(`${API_BASE}/api/orders`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(orderData)
        });

        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            throw new Error(error.detail || 'Ошибка создания заказа');
        }

        const order = await response.json();
        state.orderData = order;
        state.currentOrderId = order.id;
        state.cart = [];
        updateCartUI();
        updateCartBadge();

        // Show payment screen with payment method selection
        showPaymentScreen(order.id);
    } catch (error) {
        showToast(error.message, 'error');
    } finally {
        els.submitOrderBtn.disabled = false;
        els.submitOrderBtn.innerHTML = `
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path>
            </svg>
            Перейти к оплате
        `;
    }
}

// ===================================
// Payment Screen Functions
// ===================================
function showPaymentScreen(orderId) {
    showScreen('payment-screen');

    if (!state.orderData) return;

    const order = state.orderData;

    // Reset to step 1
    els.paymentStepMethods.classList.remove('hidden');
    els.paymentStepVerify.classList.add('hidden');
    els.paymentPromoSection.classList.add('hidden');
    els.paymentPromoInput.value = '';
    els.paymentPromoSuccess.textContent = '';
    els.paymentPromoError.textContent = '';

    // Order ID
    els.paymentOrderId.textContent = `#${order.id}`;

    // Order details
    const itemsHtml = state.cart.length > 0
        ? state.cart.map(item => `
            <div class="payment-order-item">
                <span class="payment-order-item-label">${item.name} × ${item.quantity}</span>
                <span class="payment-order-item-value">${formatPrice(item.price_uah * item.quantity)} ₴</span>
            </div>
        `).join('')
        : `
            <div class="payment-order-item">
                <span class="payment-order-item-label">${order.quantity} UC</span>
                <span class="payment-order-item-value">${formatPrice(order.total_amount)} ₴</span>
            </div>
        `;

    // Determine label for ID/code
    const idLabel = order.pubg_id?.startsWith('CODE:') ? 'Код пополнения' : 'PUBG ID';
    const idValue = order.pubg_id?.startsWith('CODE:') ? order.pubg_id.slice(5) : order.pubg_id;

    els.paymentOrderDetails.innerHTML = `
        <div class="payment-order-item">
            <span class="payment-order-item-label">${idLabel}</span>
            <span class="payment-order-item-value">${idValue}</span>
        </div>
        ${itemsHtml}
    `;

    // Total amount
    els.paymentTotalAmount.textContent = `${formatPrice(order.total_amount)} ₴`;

    // Render payment method options
    renderPaymentMethods(order.total_amount);
}

function renderPaymentMethods(amount) {
    if (!els.paymentMethodsSelect) return;

    const methods = [
        {
            id: 'liqpay',
            name: 'Карта Украины (Visa / Mastercard)',
            desc: `Оплата картой Visa / Mastercard / Google Pay / Apple Pay · ${formatPrice(amount)} ₴`,
            icon: '💳',
            recommended: true,
        },
        {
            id: 'monobank',
            name: 'Монобанк / ПриватБанк',
            desc: `Оплата через приложение Монобанк или Приват24 · ${formatPrice(amount)} ₴`,
            icon: '🏦',
        },
        {
            id: 'nowpayments',
            name: 'Криптовалюта (USDT)',
            desc: `Оплата USDT (TRC20 / ERC20) · ${formatPrice(amount)} ₴`,
            icon: '💎',
        },
    ];

    els.paymentMethodsSelect.innerHTML = methods.map(method => `
        <div class="payment-method-option${method.recommended ? ' recommended' : ''}" data-provider="${method.id}">
            ${method.recommended ? '<span class="payment-method-recommended">Рекомендуем</span>' : ''}
            <div class="payment-method-option-icon">${method.icon}</div>
            <div class="payment-method-option-info">
                <div class="payment-method-option-name">${method.name}</div>
                <div class="payment-method-option-desc">${method.desc}</div>
            </div>
            <span class="payment-method-option-arrow">›</span>
        </div>
    `).join('');

    // Add click handlers
    els.paymentMethodsSelect.querySelectorAll('.payment-method-option').forEach(el => {
        el.addEventListener('click', () => {
            const provider = el.dataset.provider;
            selectPaymentMethod(provider, state.currentOrderId);
        });
    });
}

async function selectPaymentMethod(provider, orderId) {
    try {
        showToast('Создание платежа...', 'info');

        const response = await fetch(`${API_BASE}/api/orders/${orderId}/pay`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ provider })
        });

        if (!response.ok) {
            const error = await response.json().catch(() => ({}));

            // Handle specific error codes - graceful fallback for unconfigured providers
            if (response.status === 503) {
                throw new Error(error.detail || 'Этот способ оплаты временно недоступен. Попробуйте другой.');
            }
            throw new Error(error.detail || 'Ошибка создания платежа');
        }

        const payment = await response.json();
        state.orderData.payment_url = payment.payment_url;
        state.orderData.payment_id = payment.payment_id;
        state.orderData.payment_provider = provider;

        // Show verification screen instead of directly going to status
        showVerificationScreen(orderId);
    } catch (error) {
        showToast(error.message, 'error');
    }
}

function showVerificationScreen(orderId) {
    // Switch to step 2
    els.paymentStepMethods.classList.add('hidden');
    els.paymentStepVerify.classList.remove('hidden');

    if (!state.orderData) return;

    const order = state.orderData;

    // Determine label for ID/code
    const idLabel = order.pubg_id?.startsWith('CODE:') ? 'Код пополнения' : 'PUBG ID';
    const idValue = order.pubg_id?.startsWith('CODE:') ? order.pubg_id.slice(5) : order.pubg_id;

    // Get nickname from Telegram
    const nickname = tg.initDataUnsafe?.user?.username
        ? `@${tg.initDataUnsafe.user.username}`
        : (tg.initDataUnsafe?.user?.first_name || '—');

    els.verifyOrderId.textContent = `#${order.id}`;
    els.verifyPubgId.textContent = idValue;
    els.verifyNickname.textContent = nickname;
    els.verifyPurchase.textContent = `${order.quantity} UC`;
    els.verifyTotal.textContent = `${formatPrice(order.total_amount)} ₴`;
    els.verifyPayAmount.textContent = `${formatPrice(order.total_amount)} ₴`;

    startStatusPolling(orderId);
}

async function checkPaymentStatus() {
    if (!state.currentOrderId) return;

    try {
        showToast('Проверка статуса...', 'info');

        const response = await fetch(`${API_BASE}/api/orders/${state.currentOrderId}`);
        if (!response.ok) throw new Error('Ошибка проверки');

        const order = await response.json();

        if (order.status !== state.orderData?.status) {
            state.orderData = { ...state.orderData, ...order };
            updateStatusUI(order.status);
        }

        if (['paid', 'delivering', 'delivered'].includes(order.status)) {
            showToast('Оплата получена!', 'success');
            showScreen('status-screen');
        } else if (order.status === 'pending') {
            showToast('Оплата пока не получена. Ожидайте или попробуйте позже.', 'info');
        } else {
            showToast(`Статус: ${order.status}`, 'info');
        }
    } catch (error) {
        showToast(error.message, 'error');
    }
}

async function applyPaymentPromoCode() {
    const code = els.paymentPromoInput.value.trim().toUpperCase();
    if (!code) return;

    els.paymentPromoApply.disabled = true;
    els.paymentPromoApply.textContent = 'Проверка...';

    try {
        // Use first product in cart for promo validation (but we need to handle this differently for existing order)
        const firstProductId = state.orderData?.product_id || 1;

        const response = await fetch(`${API_BASE}/api/orders/validate-promo`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ code, product_id: firstProductId })
        });

        if (response.ok) {
            const data = await response.json();
            state.promoCode = code;
            state.promoDiscount = data.discount_amount || 0;
            els.paymentPromoInput.classList.add('success');
            els.paymentPromoInput.classList.remove('error');
            els.paymentPromoSuccess.textContent = `Промокод применён! Скидка: ${formatPrice(data.discount_amount)} ₴`;
            els.paymentPromoError.textContent = '';

            // Recalculate order total with discount
            recalculateOrderWithPromo();
        } else {
            const error = await response.json();
            throw new Error(error.detail || 'Неверный промокод');
        }
    } catch (error) {
        state.promoCode = null;
        state.promoDiscount = 0;
        els.paymentPromoInput.classList.add('error');
        els.paymentPromoInput.classList.remove('success');
        els.paymentPromoError.textContent = error.message;
        els.paymentPromoSuccess.textContent = '';
    } finally {
        els.paymentPromoApply.disabled = false;
        els.paymentPromoApply.textContent = 'Применить';
    }
}

function recalculateOrderWithPromo() {
    if (!state.orderData) return;

    const baseAmount = state.orderData.base_amount || state.orderData.total_amount;
    const tipAmount = state.orderData.tip || 0;
    const newTotal = Math.max(0, baseAmount + tipAmount - state.promoDiscount);

    // Update the order via API (need backend endpoint)
    // For now just update the display
    els.verifyTotal.textContent = `${formatPrice(newTotal)} ₴`;
    els.verifyPayAmount.textContent = `${formatPrice(newTotal)} ₴`;
    els.paymentTotalAmount.textContent = `${formatPrice(newTotal)} ₴`;

    // Update order data
    state.orderData.total_amount = newTotal;
}

function showStatusScreen(orderId) {
    showScreen('status-screen');

    if (state.orderData) {
        els.detailOrderId.textContent = `#${state.orderData.id}`;

        // Determine label for ID/code
        const idLabel = state.orderData.pubg_id?.startsWith('CODE:') ? 'Код пополнения' : 'PUBG ID';
        const idValue = state.orderData.pubg_id?.startsWith('CODE:') ? state.orderData.pubg_id.slice(5) : state.orderData.pubg_id;

        els.detailIdLabel.textContent = idLabel;
        els.detailIdValue.textContent = idValue;
        els.detailUc.textContent = `${state.orderData.quantity} UC`;
        els.detailAmount.textContent = `${formatPrice(state.orderData.total_amount)} ₴`;
        els.detailProvider.textContent = state.orderData.payment_provider?.toUpperCase() || '—';
    }
    els.statusSubtitle.textContent = `Заказ #${orderId}`;
    updateStatusUI(state.orderData?.status || 'pending');
}

function updateStatusUI(status) {
    const statusConfig = {
        pending: { iconClass: 'icon-pending', title: 'Ожидание оплаты', desc: 'Оплатите заказ выбранным способом', showPayBtn: !!state.orderData?.payment_url },
        paid: { iconClass: 'icon-paid', title: 'Оплачено!', desc: 'Админ вышлет UC в течение 5–30 минут', showPayBtn: false },
        delivering: { iconClass: 'icon-delivering', title: 'Выдача UC...', desc: 'Пополняем ваш счёт', showPayBtn: false },
        delivered: { iconClass: 'icon-delivered', title: 'UC зачислены!', desc: 'Проверьте баланс в игре. Спасибо за покупку!', showPayBtn: false },
        failed: { iconClass: 'icon-paid', title: 'Ошибка оплаты', desc: 'Оплата не прошла. Попробуйте снова.', showPayBtn: !!state.orderData?.payment_url },
        cancelled: { iconClass: 'icon-paid', title: 'Отменён', desc: 'Заказ был отменён.', showPayBtn: false },
    };

    const config = statusConfig[status] || statusConfig.pending;

    // Update status icon
    if (els.statusIcon) {
        // Hide all icons, show only current
        const icons = els.statusIcon.querySelectorAll('svg');
        icons.forEach(icon => icon.style.display = 'none');
        const currentIcon = els.statusIcon.querySelector(`.${config.iconClass}`);
        if (currentIcon) currentIcon.style.display = 'block';
    }

    els.statusTitle.textContent = config.title;
    els.statusDescription.textContent = config.desc;
    if (els.payBtn) els.payBtn.style.display = config.showPayBtn ? 'flex' : 'none';

    const statuses = ['pending', 'paid', 'delivering', 'delivered'];
    const currentIndex = statuses.indexOf(status);

    statuses.forEach((s, i) => {
        const item = document.querySelector(`.timeline-item[data-status="${s}"]`);
        if (!item) return;
        item.classList.remove('active', 'completed');
        if (i < currentIndex) item.classList.add('completed');
        else if (i === currentIndex) item.classList.add('active');
    });

    // Update progress bar height
    const timeline = document.getElementById('status-timeline');
    if (timeline) {
        const progressPercent = ((currentIndex + 1) / statuses.length) * 100;
        timeline.style.setProperty('--progress-height', `${progressPercent}%`);
    }

    const timeEl = document.getElementById(`time-${status}`);
    if (timeEl && !timeEl.textContent.trim().startsWith('—')) return;
    if (timeEl) timeEl.textContent = new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
}

function startStatusPolling(orderId) {
    if (state.pollInterval) clearInterval(state.pollInterval);

    state.pollInterval = setInterval(async () => {
        try {
            const response = await fetch(`${API_BASE}/api/orders/${orderId}`);
            if (!response.ok) return;

            const order = await response.json();
            if (order.status !== state.orderData?.status) {
                state.orderData = { ...state.orderData, ...order };
                updateStatusUI(order.status);

                if (['delivered', 'failed', 'cancelled'].includes(order.status)) {
                    clearInterval(state.pollInterval);
                    state.pollInterval = null;
                    try {
                        if (order.status === 'delivered') tg.HapticFeedback?.notificationOccurred?.('success');
                        else if (order.status === 'failed') tg.HapticFeedback?.notificationOccurred?.('error');
                    } catch (e) { /* ignore */ }
                }
            }
        } catch (error) {
            console.error('Polling error:', error);
        }
    }, 5000);
}

function showScreen(screenId) {
    document.querySelectorAll('.screen').forEach(screen => screen.classList.remove('active'));
    const target = document.getElementById(screenId);
    if (target) target.classList.add('active');
}

function copyOrderId() {
    if (!state.currentOrderId) return;
    navigator.clipboard.writeText(`#${state.currentOrderId}`).then(() => {
        showToast('ID заказа скопирован', 'success');
    }).catch(() => showToast('Не удалось скопировать', 'error'));
}

function showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;

    const icons = { success: '✅', error: '❌', warning: '⚠️', info: 'ℹ️' };

    toast.innerHTML = `
        <span class="toast-icon">${icons[type]}</span>
        <span class="toast-message">${message}</span>
        <button class="toast-close" onclick="this.parentElement.remove()">×</button>
    `;

    container.appendChild(toast);
    setTimeout(() => {
        toast.style.animation = 'slideInRight 0.3s ease reverse';
        setTimeout(() => toast.remove(), 300);
    }, 4000);
}

function renderDemoCatalog() {
    state.products = [
        { id: 1, uc_amount: 60, name: '60 UC', description: 'Мини пакет — для небольших покупок', price_uah: 49, cost_uah: 35, profit_uah: 14, is_custom: false },
        { id: 2, uc_amount: 325, name: '325 UC', description: '300 + 25 UC бонус', price_uah: 230, cost_uah: 170, profit_uah: 60, is_custom: false },
        { id: 3, uc_amount: 660, name: '660 UC', description: '600 + 60 UC бонус', price_uah: 460, cost_uah: 340, profit_uah: 120, is_custom: false },
        { id: 4, uc_amount: 1800, name: '1800 UC', description: '1500 + 300 UC бонус', price_uah: 1150, cost_uah: 850, profit_uah: 300, is_custom: false },
        { id: 5, uc_amount: 3850, name: '3850 UC', description: '3000 + 850 UC бонус', price_uah: 2300, cost_uah: 1700, profit_uah: 600, is_custom: false },
        { id: 6, uc_amount: 8100, name: '8100 UC', description: '6000 + 2100 UC бонус', price_uah: 4600, cost_uah: 3400, profit_uah: 1200, is_custom: false },
        { id: 7, uc_amount: 1000, name: 'Своё количество', description: 'Введите нужное количество UC (от 60 до 10000)', price_uah: 500, cost_uah: 375, profit_uah: 125, is_custom: true, min_uc: 60, max_uc: 10000 },
    ];
    renderPackages();
    updateCustomPackageUI();
    showToast('Демо-режим: тестовые цены', 'warning');
}

// PWA Installation
let deferredPrompt = null;

function checkPwaInstall() {
    window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault();
        deferredPrompt = e;
        if (els.pwaInstallBtn) {
            els.pwaInstallBtn.classList.remove('hidden');
        }
    });

    // Also show on iOS
    if (navigator.standalone === false && /iPhone|iPad|iPod/.test(navigator.userAgent)) {
        if (els.pwaInstallBtn) {
            els.pwaInstallBtn.classList.remove('hidden');
        }
    }
}

function promptPwaInstall() {
    if (deferredPrompt) {
        deferredPrompt.prompt();
        deferredPrompt.userChoice.then((choiceResult) => {
            if (choiceResult.outcome === 'accepted') {
                showToast('Приложение установлено!', 'success');
            }
            deferredPrompt = null;
            if (els.pwaInstallBtn) {
                els.pwaInstallBtn.classList.add('hidden');
            }
        });
    } else if (/iPhone|iPad|iPod/.test(navigator.userAgent)) {
        showToast('Для установки: нажмите "Поделиться" → "На экран "Домой"', 'info');
    }
}

// Add spinning animation for submit button
const style = document.createElement('style');
style.textContent = `
    @keyframes spin {
        to { transform: rotate(360deg); }
    }
    .spinning {
        animation: spin 0.8s linear infinite;
    }
`;
document.head.appendChild(style);

try {
    tg.BackButton.onClick(() => {
        const active = document.querySelector('.screen.active');
        if (active?.id === 'order-screen') {
            closeCartPanel();
            showScreen('catalog-screen');
        } else if (active?.id === 'catalog-screen') {
            tg.close();
        } else if (active?.id !== 'status-screen' && active?.id !== 'payment-screen') {
            tg.close();
        }
    });
} catch (e) { /* ignore */ }

try {
    new MutationObserver(() => {
        const active = document.querySelector('.screen.active');
        if (active?.id === 'order-screen' || active?.id === 'status-screen' || active?.id === 'payment-screen') {
            tg.BackButton.show();
        } else {
            tg.BackButton.hide();
        }
    }).observe(document.getElementById('main-content'), { childList: true, subtree: true, attributes: true });
} catch (e) { /* ignore */ }

window.ucShop = { state, API_BASE };