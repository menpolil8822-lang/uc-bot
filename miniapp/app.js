/* ===================================
   Vendetta UC — Mini App logic
   Dark gamer theme, neon emerald accents, smooth animations
   =================================== */

let API_BASE = '';
const tg = window.Telegram.WebApp;

const state = {
    products: [],
    search: '',
    tab: 'all',
    cart: [],
    checkoutStep: 1,
    promoCode: null,
    promoDiscount: 0,
    tipPercent: 0,
    pubgId: '',
    email: '',
    orderData: null,
    currentOrderId: null,
    pollInterval: null,
    selectedPaymentProvider: null,
    userStats: { orders: 0, uc_sold: 0, referrals: 0, referral_uc: 0 },
    customUcAmount: 325,
    customQty: 1,
    deferredPrompt: null,
};

const els = {};

document.addEventListener('DOMContentLoaded', async () => {
    cacheElements();
    setupEventListeners();
    initTelegramWebApp();

    await upsertUser();
    await loadCatalog();
    await loadUserStats();
    showScreen('catalog-screen');
    checkPwaInstall();
});

function cacheElements() {
    // Screens
    els.catalogScreen = document.getElementById('catalog-screen');
    els.statusScreen = document.getElementById('status-screen');
    els.profileScreen = document.getElementById('profile-screen');
    els.paymentScreen = document.getElementById('payment-screen');

    // Catalog elements
    els.packagesGridAll = document.getElementById('packages-grid-all');
    els.packagesGridPopular = document.getElementById('packages-grid-popular');
    els.searchInput = document.getElementById('search-input');
    els.tabs = document.querySelectorAll('.tab');
    els.pwaInstallBtn = document.getElementById('pwa-install-btn');
    els.pwaInstallBtnProfile = document.getElementById('pwa-install-btn-profile');

    // Custom UC elements
    els.customUcSlider = document.getElementById('custom-uc-slider');
    els.customUcInput = document.getElementById('custom-uc-input');
    els.customPricePreview = document.getElementById('custom-price-preview');
    els.customQty = document.getElementById('custom-qty');
    els.customAddBtn = document.getElementById('custom-add-btn');

    // Checkout Drawer
    els.checkoutDrawer = document.getElementById('checkout-drawer');
    els.checkoutBackdrop = document.getElementById('checkout-backdrop');
    els.checkoutHandle = document.getElementById('checkout-handle');
    els.checkoutClose = document.getElementById('checkout-close');
    els.checkoutStepsIndicator = document.getElementById('checkout-steps-indicator');
    els.step1 = document.getElementById('step-1');
    els.step2 = document.getElementById('step-2');
    els.step3 = document.getElementById('step-3');
    els.step4 = document.getElementById('step-4');
    els.checkoutCartItems = document.getElementById('checkout-cart-items');
    els.step1Next = document.getElementById('step1-next');
    els.step2Prev = document.getElementById('step2-prev');
    els.step2Next = document.getElementById('step2-next');
    els.step3Prev = document.getElementById('step3-prev');
    els.step3Next = document.getElementById('step3-next');
    els.step4Prev = document.getElementById('step4-prev');
    els.step4Pay = document.getElementById('step4-pay');
    els.checkoutPubgId = document.getElementById('checkout-pubg-id');
    els.checkoutPubgIdError = document.getElementById('checkout-pubg-id-error');
    els.checkoutPromoCode = document.getElementById('checkout-promo-code');
    els.checkoutApplyPromo = document.getElementById('checkout-apply-promo');
    els.checkoutPromoSuccess = document.getElementById('checkout-promo-success');
    els.checkoutPromoError = document.getElementById('checkout-promo-error');
    els.checkoutTipButtons = document.querySelectorAll('.tip-btn[data-tip]');
    els.checkoutTipCustom = document.getElementById('checkout-tip-custom');
    els.checkoutEmail = document.getElementById('checkout-email');
    els.checkoutPaymentMethods = document.getElementById('checkout-payment-methods');
    els.summaryItemsCount = document.getElementById('summary-items-count');
    els.summaryPubgLabel = document.getElementById('summary-pubg-label');
    els.summaryPubgValue = document.getElementById('summary-pubg-value');
    els.summaryBase = document.getElementById('summary-base');
    els.summaryTipPercent = document.getElementById('summary-tip-percent');
    els.summaryTip = document.getElementById('summary-tip');
    els.summaryPromoRow = document.getElementById('summary-promo-row');
    els.summaryPromoCode = document.getElementById('summary-promo-code');
    els.summaryPromoDiscount = document.getElementById('summary-promo-discount');
    els.summaryTotal = document.getElementById('summary-total');

    // Status Screen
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
    els.statusSubtitle = document.getElementById('status-subtitle');
    els.progressTracker = document.getElementById('progress-tracker');

    // Profile Screen
    els.profileName = document.getElementById('profile-name');
    els.profileId = document.getElementById('profile-id');
    els.referralLink = document.getElementById('referral-link');
    els.copyReferralBtn = document.getElementById('copy-referral-btn');
    els.referralCount = document.getElementById('referral-count');
    els.referralEarnings = document.getElementById('referral-earnings');
    els.orderHistory = document.getElementById('order-history');

    // Bottom nav
    els.navButtons = document.querySelectorAll('.nav-btn');

    // Profile button in header
    els.profileBtn = document.getElementById('profile-btn');
}

function setupEventListeners() {
    // Search
    if (els.searchInput) {
        let debounceTimer;
        els.searchInput.addEventListener('input', (e) => {
            clearTimeout(debounceTimer);
            debounceTimer = setTimeout(() => {
                state.search = e.target.value.trim().toLowerCase();
                renderPackages();
            }, 300);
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

    // Custom UC slider & input sync
    if (els.customUcSlider && els.customUcInput) {
        els.customUcSlider.addEventListener('input', (e) => {
            state.customUcAmount = parseInt(e.target.value, 10);
            els.customUcInput.value = state.customUcAmount;
            updateCustomPricePreview();
        });
        els.customUcInput.addEventListener('input', (e) => {
            const value = parseInt(e.target.value, 10);
            if (!isNaN(value) && value >= 325 && value <= 81000) {
                state.customUcAmount = value;
                els.customUcSlider.value = value;
                updateCustomPricePreview();
            }
        });
    }

    // Custom UC qty stepper
    document.addEventListener('click', (e) => {
        const btn = e.target.closest('.stepper-btn[data-target="custom"]');
        if (btn) {
            const action = btn.classList.contains('stepper-increase') ? 'increase' : 'decrease';
            const currentQty = parseInt(els.customQty?.textContent || '1', 10);
            const newQty = action === 'increase' ? currentQty + 1 : Math.max(1, currentQty - 1);
            if (els.customQty) els.customQty.textContent = newQty;
            state.customQty = newQty;
        }
    });

    // Custom add to cart
    if (els.customAddBtn) {
        els.customAddBtn.addEventListener('click', addCustomToCart);
    }

    // Package cards - event delegation
    [els.packagesGridAll, els.packagesGridPopular].forEach(grid => {
        if (grid) {
            grid.addEventListener('click', (e) => handlePackageCardClick(e));
        }
    });

    // Checkout drawer
    if (els.checkoutHandle) {
        els.checkoutHandle.addEventListener('click', toggleCheckoutDrawer);
    }
    if (els.checkoutClose) {
        els.checkoutClose.addEventListener('click', closeCheckoutDrawer);
    }
    if (els.checkoutBackdrop) {
        els.checkoutBackdrop.addEventListener('click', closeCheckoutDrawer);
    }

    // Checkout steps navigation
    if (els.step1Next) els.step1Next.addEventListener('click', () => goToCheckoutStep(2));
    if (els.step2Prev) els.step2Prev.addEventListener('click', () => goToCheckoutStep(1));
    if (els.step2Next) els.step2Next.addEventListener('click', () => validatePubgIdAndProceed());
    if (els.step3Prev) els.step3Prev.addEventListener('click', () => goToCheckoutStep(2));
    if (els.step3Next) els.step3Next.addEventListener('click', () => goToCheckoutStep(4));
    if (els.step4Prev) els.step4Prev.addEventListener('click', () => goToCheckoutStep(3));
    if (els.step4Pay) els.step4Pay.addEventListener('click', processPayment);

    // PUBG ID validation
    if (els.checkoutPubgId) {
        els.checkoutPubgId.addEventListener('input', validatePubgId);
        els.checkoutPubgId.addEventListener('blur', validatePubgId);
    }

    // Promo code
    if (els.checkoutApplyPromo) {
        els.checkoutApplyPromo.addEventListener('click', applyPromoCode);
    }
    if (els.checkoutPromoCode) {
        els.checkoutPromoCode.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') applyPromoCode();
        });
    }

    // Tip selector
    els.checkoutTipButtons.forEach(btn => {
        btn.addEventListener('click', () => selectTipPercent(parseInt(btn.dataset.tip, 10)));
    });
    if (els.checkoutTipCustom) {
        els.checkoutTipCustom.addEventListener('input', (e) => {
            const val = parseInt(e.target.value, 10);
            if (!isNaN(val) && val >= 0 && val <= 100) selectTipPercent(val);
        });
    }

    // Profile button
    if (els.profileBtn) {
        els.profileBtn.addEventListener('click', () => showProfileScreen());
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
    [els.pwaInstallBtn, els.pwaInstallBtnProfile].forEach(btn => {
        if (btn) btn.addEventListener('click', promptPwaInstall);
    });

    // Back button handling
    try {
        tg.BackButton.onClick(() => {
            const active = document.querySelector('.screen.active');
            if (active?.id === 'catalog-screen') {
                if (!els.checkoutDrawer.classList.contains('hidden')) {
                    closeCheckoutDrawer();
                } else {
                    tg.close();
                }
            } else if (active?.id === 'status-screen' || active?.id === 'payment-screen') {
                showScreen('catalog-screen');
            } else if (active?.id === 'profile-screen') {
                showScreen('catalog-screen');
            }
        });
    } catch (e) { /* ignore */ }

    try {
        new MutationObserver(() => {
            const active = document.querySelector('.screen.active');
            if (active?.id === 'status-screen' || active?.id === 'payment-screen' || active?.id === 'profile-screen' || !els.checkoutDrawer.classList.contains('hidden')) {
                tg.BackButton.show();
            } else {
                tg.BackButton.hide();
            }
        }).observe(document.getElementById('main-content'), { childList: true, subtree: true, attributes: true });
    } catch (e) { /* ignore */ }
}

function initTelegramWebApp() {
    try {
        tg.expand();
        tg.setHeaderColor('#0a0f0d');
        tg.setBackgroundColor('#0a0f0d');
    } catch (e) { /* not in Telegram */ }
    if (tg.initData) window.tgInitData = tg.initData;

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
            headers: { 'Content-Type': 'application/json' },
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
        const response = await fetch(`${baseUrl}/api/orders/user/${userId}`);

        if (!response.ok) return;

        const orders = await response.json();
        state.userStats.orders = orders.filter(o => o.status === 'delivered').length;
        state.userStats.uc_sold = orders.reduce((sum, o) => sum + (o.quantity || 0), 0);
        state.userStats.referrals = orders.filter(o => o.status === 'delivered').length; // TODO: fix from referral endpoint
        state.userStats.referral_uc = orders.reduce((sum, o) => sum + (o.profit_amount || 0), 0);
    } catch (e) {
        console.warn('Failed to load user stats:', e);
    }
}

async function loadCatalog() {
    try {
        const response = await fetch(`${API_BASE}/api/catalog`);
        if (!response.ok) throw new Error('Failed to load catalog');
        state.products = await response.json();
        renderPackages();
        updateCustomPricePreview();
    } catch (error) {
        console.error('Catalog load error:', error);
        showToast('Ошибка загрузки каталога', 'error');
        renderDemoCatalog();
    }
}

function renderPackages() {
    [els.packagesGridAll, els.packagesGridPopular].forEach(grid => {
        if (grid) grid.innerHTML = '';
    });

    let products = state.products.filter(p => !p.is_custom);

    if (state.tab === 'popular') {
        products = products.filter(p => p.uc_amount >= 1800);
    }

    if (state.search) {
        products = products.filter(p =>
            `${p.name} ${p.uc_amount} ${p.description || ''}`.toLowerCase().includes(state.search)
        );
    }

    const targetGrid = state.tab === 'popular' ? els.packagesGridPopular : els.packagesGridAll;
    if (!targetGrid) return;

    if (!products.length) {
        targetGrid.innerHTML = `
            <div class="empty-state" style="grid-column: 1 / -1; text-align: center; padding: var(--space-10); color: var(--text-muted);">
                <div style="font-size: 3rem; margin-bottom: var(--space-3);">🔍</div>
                Ничего не найдено
            </div>`;
        return;
    }

    products.forEach(product => targetGrid.appendChild(createPackageCard(product)));
}

function createPackageCard(product) {
    const card = document.createElement('div');
    card.className = 'package-card';
    card.dataset.productId = product.id;

    const isPopular = product.uc_amount >= 1800;
    if (isPopular) card.classList.add('popular');

    const bonusUc = getBonusUc(product.uc_amount);
    const hasBonus = bonusUc > 0;

    card.innerHTML = `
        <div class="uc-badge">
            <span class="uc-amount">${product.uc_amount}</span>
            ${hasBonus ? `<span class="uc-bonus">+${bonusUc} бонус</span>` : ''}
        </div>
        <div class="uc-coin">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
                <circle cx="12" cy="12" r="10" stroke="#10B981" stroke-width="2"/>
                <text x="12" y="16" text-anchor="middle" font-size="8" font-weight="bold" fill="#10B981">UC</text>
            </svg>
        </div>
        <div class="package-name">${product.name || `${product.uc_amount} UC`}</div>
        <div class="package-price">
            <span class="price-value">${formatPrice(product.price_uah)}</span>
            <span class="price-currency">₴</span>
        </div>
        <div class="stepper" data-target="${product.id}">
            <button class="stepper-btn stepper-decrease" data-target="${product.id}" data-action="decrease" aria-label="Уменьшить">−</button>
            <span class="stepper-value" id="qty-${product.id}">1</span>
            <button class="stepper-btn stepper-increase" data-target="${product.id}" data-action="increase" aria-label="Увеличить">+</button>
        </div>
        <button class="btn btn-primary btn-full package-add" data-product-id="${product.id}" data-name="${product.name || `${product.uc_amount} UC`}" data-price="${product.price_uah}" data-uc="${product.uc_amount}" data-custom="false" data-cost="${product.cost_uah || 0}" data-profit="${product.profit_uah || 0}">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <circle cx="9" cy="21" r="1"></circle>
                <circle cx="20" cy="21" r="1"></circle>
                <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"></path>
            </svg>
            В корзину
        </button>
    `;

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

function getBonusUc(amount) {
    if (amount === 325) return 25;
    if (amount === 660) return 60;
    if (amount === 1800) return 300;
    if (amount === 3850) return 850;
    if (amount === 8100) return 2100;
    if (amount === 16200) return 4200;
    if (amount === 24300) return 6300;
    if (amount === 32400) return 8400;
    if (amount === 40500) return 10500;
    if (amount === 81000) return 21000;
    return 0;
}

function formatPrice(value) {
    const n = Number(value) || 0;
    return n % 1 === 0 ? n.toFixed(0) : n.toFixed(2);
}

function handlePackageCardClick(e) {
    const stepperBtn = e.target.closest('.stepper-btn');
    if (stepperBtn) {
        const target = stepperBtn.dataset.target;
        const action = stepperBtn.classList.contains('stepper-increase') ? 'increase' : 'decrease';
        handleStepperClick(target, action);
        return;
    }

    const addBtn = e.target.closest('.package-add');
    if (addBtn) return;

    const card = e.target.closest('.package-card');
    if (!card) return;

    const productId = parseInt(card.dataset.productId, 10);
    const product = state.products.find(p => p.id === productId);
    if (!product) return;

    document.querySelectorAll('.package-card').forEach(c => {
        c.classList.toggle('selected', parseInt(c.dataset.productId, 10) === productId);
    });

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

    for (let i = 0; i < qty; i++) {
        addToCart(productData);
    }
}

function handleStepperClick(target, action) {
    if (target === 'custom') return;

    const productId = parseInt(target, 10);
    const qtyEl = document.getElementById(`qty-${productId}`);
    if (qtyEl) {
        const currentQty = parseInt(qtyEl.textContent || '1', 10);
        const newQty = action === 'increase' ? currentQty + 1 : Math.max(1, currentQty - 1);
        qtyEl.textContent = newQty;
    }
}

function updateCustomPricePreview() {
    if (!els.customPricePreview) return;

    const customProduct = state.products.find(p => p.is_custom);
    if (!customProduct) return;

    const pricePerUc = customProduct.price_uah / customProduct.uc_amount;
    const totalPrice = pricePerUc * state.customUcAmount * state.customQty;

    const priceValueEl = els.customPricePreview.querySelector('.price-value');
    if (priceValueEl) {
        priceValueEl.textContent = formatPrice(totalPrice);
    }
}

function addCustomToCart() {
    const customProduct = state.products.find(p => p.is_custom);
    if (!customProduct || !state.customUcAmount) return;

    const pricePerUc = customProduct.price_uah / customProduct.uc_amount;
    const costPerUc = (customProduct.cost_uah || 0) / customProduct.uc_amount;
    const profitPerUc = (customProduct.profit_uah || 0) / customProduct.uc_amount;

    const productData = {
        product_id: customProduct.id,
        name: `${state.customUcAmount} UC`,
        price_uah: pricePerUc * state.customUcAmount,
        uc_amount: state.customUcAmount,
        is_custom: true,
        custom_quantity: state.customUcAmount,
        cost_uah: costPerUc * state.customUcAmount,
        profit_uah: profitPerUc * state.customUcAmount,
    };

    for (let i = 0; i < state.customQty; i++) {
        addToCart(productData);
    }

    // Reset custom input
    state.customUcAmount = 325;
    state.customQty = 1;
    if (els.customUcSlider) els.customUcSlider.value = 325;
    if (els.customUcInput) els.customUcInput.value = 325;
    if (els.customQty) els.customQty.textContent = 1;
    updateCustomPricePreview();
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

    // Auto-open checkout drawer
    setTimeout(() => openCheckoutDrawer(), 300);
}

function removeFromCart(index) {
    state.cart.splice(index, 1);
    updateCartUI();
    updateCartBadge();
    updateCheckoutCartUI();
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
    updateCheckoutCartUI();
}

function updateCartUI() {
    // Update floating cart badge only
    updateCartBadge();
}

function updateCartBadge() {
    const badge = document.getElementById('cart-badge');
    const count = state.cart.reduce((sum, item) => sum + (item.quantity || 1), 0);
    if (badge) {
        badge.textContent = count;
        badge.style.display = count > 0 ? 'flex' : 'none';
    }
}

function openCheckoutDrawer() {
    if (els.checkoutDrawer) {
        els.checkoutDrawer.classList.remove('hidden');
        els.checkoutBackdrop.classList.remove('hidden');
        goToCheckoutStep(1);
        try { tg.HapticFeedback?.impactOccurred?.('light'); } catch (e) { /* ignore */ }
    }
}

function closeCheckoutDrawer() {
    if (els.checkoutDrawer) {
        els.checkoutDrawer.classList.add('hidden');
        els.checkoutBackdrop.classList.add('hidden');
    }
}

function toggleCheckoutDrawer() {
    if (els.checkoutDrawer.classList.contains('hidden')) {
        openCheckoutDrawer();
    } else {
        closeCheckoutDrawer();
    }
}

function goToCheckoutStep(step) {
    state.checkoutStep = step;

    // Update step indicators
    document.querySelectorAll('.step-indicator').forEach((indicator, index) => {
        const stepNum = index + 1;
        indicator.classList.remove('active', 'completed');
        if (stepNum < step) indicator.classList.add('completed');
        else if (stepNum === step) indicator.classList.add('active');
    });

    // Update step content
    [els.step1, els.step2, els.step3, els.step4].forEach((el, index) => {
        if (el) {
            if (index + 1 === step) {
                el.hidden = false;
                el.classList.add('active');
            } else {
                el.hidden = true;
                el.classList.remove('active');
            }
        }
    });

    // Update specific step content
    if (step === 1) {
        updateCheckoutCartUI();
        const canProceed = state.cart.length > 0;
        if (els.step1Next) els.step1Next.disabled = !canProceed;
    } else if (step === 2) {
        validatePubgId();
    } else if (step === 3) {
        updateCheckoutSummary();
    } else if (step === 4) {
        updateCheckoutSummary();
        renderCheckoutPaymentMethods();
    }
}

function updateCheckoutCartUI() {
    if (!els.checkoutCartItems) return;

    if (state.cart.length === 0) {
        els.checkoutCartItems.innerHTML = `
            <div class="cart-empty-state">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5">
                    <circle cx="9" cy="21" r="1"></circle>
                    <circle cx="20" cy="21" r="1"></circle>
                    <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"></path>
                </svg>
                <p>Корзина пуста</p>
                <span>Добавьте пакеты UC из каталога</span>
            </div>
        `;
        return;
    }

    els.checkoutCartItems.innerHTML = '';
    state.cart.forEach((item, index) => {
        const itemTotal = item.price_uah * item.quantity;
        const el = document.createElement('div');
        el.className = 'cart-item';
        el.innerHTML = `
            <div class="cart-item-icon">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <circle cx="12" cy="12" r="10" stroke="#10B981" stroke-width="2"/>
                    <text x="12" y="16" text-anchor="middle" font-size="8" font-weight="bold" fill="#10B981">UC</text>
                </svg>
            </div>
            <div class="cart-item-info">
                <div class="cart-item-name">${item.name}</div>
                <div class="cart-item-uc">${item.uc_amount} UC × ${item.quantity}</div>
            </div>
            <div class="cart-item-stepper">
                <button class="stepper-btn stepper-decrease" data-index="${index}" data-action="decrease" aria-label="Уменьшить">−</button>
                <span class="stepper-value">${item.quantity}</span>
                <button class="stepper-btn stepper-increase" data-index="${index}" data-action="increase" aria-label="Увеличить">+</button>
            </div>
            <div class="cart-item-price">${formatPrice(itemTotal)} ₴</div>
            <button class="cart-item-remove" data-index="${index}" aria-label="Удалить">×</button>
        `;
        els.checkoutCartItems.appendChild(el);
    });

    // Add event listeners for cart item steppers and remove buttons
    els.checkoutCartItems.querySelectorAll('.stepper-btn[data-index]').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const index = parseInt(e.currentTarget.dataset.index, 10);
            const action = e.currentTarget.dataset.action;
            updateCartQuantity(index, action === 'increase' ? 1 : -1);
        });
    });
    els.checkoutCartItems.querySelectorAll('.cart-item-remove').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const index = parseInt(e.currentTarget.dataset.index, 10);
            removeFromCart(index);
        });
    });
}

function validatePubgId() {
    const value = els.checkoutPubgId?.value.trim() || '';
    const isValid = /^\d{5,12}$/.test(value);
    state.pubgId = value;

    if (value === '') {
        clearFieldError(els.checkoutPubgId);
        if (els.checkoutPubgIdError) els.checkoutPubgIdError.textContent = '';
    } else if (!isValid) {
        setFieldError(els.checkoutPubgId);
        if (els.checkoutPubgIdError) els.checkoutPubgIdError.textContent = 'PUBG ID должен содержать 5–12 цифр';
    } else {
        setFieldSuccess(els.checkoutPubgId);
        if (els.checkoutPubgIdError) els.checkoutPubgIdError.textContent = '';
    }

    if (els.step2Next) els.step2Next.disabled = !isValid;
    updateCheckoutSummary();
    return isValid;
}

function validatePubgIdAndProceed() {
    if (validatePubgId()) {
        goToCheckoutStep(3);
    }
}

function setFieldError(input) {
    input?.classList.add('error');
    input?.classList.remove('success');
}

function setFieldSuccess(input) {
    input?.classList.add('success');
    input?.classList.remove('error');
}

function clearFieldError(input) {
    input?.classList.remove('error', 'success');
}

async function applyPromoCode() {
    const code = els.checkoutPromoCode?.value.trim().toUpperCase();
    if (!code) return;

    els.checkoutApplyPromo.disabled = true;
    els.checkoutApplyPromo.textContent = 'Проверка...';

    try {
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
            els.checkoutPromoCode.classList.add('success');
            els.checkoutPromoCode.classList.remove('error');
            els.checkoutPromoSuccess.textContent = `Промокод применён! Скидка: ${formatPrice(data.discount_amount)} ₴`;
            els.checkoutPromoError.textContent = '';
        } else {
            const error = await response.json();
            throw new Error(error.detail || 'Неверный промокод');
        }
    } catch (error) {
        state.promoCode = null;
        state.promoDiscount = 0;
        els.checkoutPromoCode.classList.add('error');
        els.checkoutPromoCode.classList.remove('success');
        els.checkoutPromoError.textContent = error.message;
        els.checkoutPromoSuccess.textContent = '';
    } finally {
        els.checkoutApplyPromo.disabled = false;
        els.checkoutApplyPromo.textContent = 'Применить';
        updateCheckoutSummary();
    }
}

function selectTipPercent(percent) {
    state.tipPercent = Math.max(0, Math.min(100, percent));

    els.checkoutTipButtons.forEach(btn => {
        btn.classList.toggle('active', parseInt(btn.dataset.tip, 10) === state.tipPercent);
    });
    if (els.checkoutTipCustom) {
        els.checkoutTipCustom.value = state.tipPercent;
    }

    updateCheckoutSummary();
}

function updateCheckoutSummary() {
    if (!state.cart.length) return;

    const basePrice = state.cart.reduce((sum, item) => sum + item.price_uah * item.quantity, 0);
    const tipAmount = basePrice * (state.tipPercent / 100);
    const promoAmount = state.promoDiscount;
    const total = Math.max(0, basePrice + tipAmount - promoAmount);

    if (els.summaryItemsCount) els.summaryItemsCount.textContent = `${state.cart.length} товар(ов)`;
    if (els.summaryPubgValue) els.summaryPubgValue.textContent = state.pubgId || '—';
    if (els.summaryBase) els.summaryBase.textContent = `${formatPrice(basePrice)} ₴`;
    if (els.summaryTipPercent) els.summaryTipPercent.textContent = state.tipPercent;
    if (els.summaryTip) els.summaryTip.textContent = `+${formatPrice(tipAmount)} ₴`;

    if (state.promoCode && promoAmount > 0) {
        if (els.summaryPromoCode) els.summaryPromoCode.textContent = `(${state.promoCode})`;
        if (els.summaryPromoDiscount) els.summaryPromoDiscount.textContent = `-${formatPrice(promoAmount)} ₴`;
        if (els.summaryPromoRow) els.summaryPromoRow.classList.remove('hidden');
    } else {
        if (els.summaryPromoRow) els.summaryPromoRow.classList.add('hidden');
    }

    if (els.summaryTotal) els.summaryTotal.textContent = `${formatPrice(total)} ₴`;

    // Enable/disable pay button
    const isValid = /^\d{5,12}$/.test(state.pubgId);
    if (els.step4Pay) els.step4Pay.disabled = !isValid || state.cart.length === 0 || !state.selectedPaymentProvider;
}

async function renderCheckoutPaymentMethods() {
    if (!els.checkoutPaymentMethods || !state.orderData) return;

    const amount = state.orderData.total_amount;

    // Fetch available providers from API
    let methods = [];
    try {
        const response = await fetch(`${API_BASE}/api/payment-methods/available`);
        if (response.ok) {
            const data = await response.json();
            methods = data.providers || [];
        }
    } catch (e) {
        console.warn('Failed to fetch payment methods:', e);
    }

    // Fallback if API call fails
    if (!methods.length) {
        methods = [
            { id: 'liqpay', name: 'Карта Украины (Visa / Mastercard)', desc: `Оплата картой Visa / Mastercard / Google Pay / Apple Pay · ${formatPrice(amount)} ₴`, icon: '💳', recommended: true },
            { id: 'monobank', name: 'Монобанк / Приват24', desc: `Оплата через приложение Монобанк или Приват24 · ${formatPrice(amount)} ₴`, icon: '🏦' },
            { id: 'nowpayments', name: 'Криптовалюта (USDT)', desc: `Оплата USDT (TRC20 / ERC20) · ${formatPrice(amount)} ₴`, icon: '💎' },
        ];
    }

    els.checkoutPaymentMethods.innerHTML = methods.map(method => `
        <button class="payment-method-btn${method.recommended ? ' recommended' : ''}" data-provider="${method.id}">
            ${method.recommended ? '<span class="payment-method-recommended">Рекомендуем</span>' : ''}
            <div class="payment-method-icon">${method.icon}</div>
            <div class="payment-method-info">
                <div class="payment-method-name">${method.name}</div>
                <div class="payment-method-desc">${method.desc}</div>
            </div>
            <div class="payment-method-radio"></div>
        </button>
    `).join('');

    els.checkoutPaymentMethods.querySelectorAll('.payment-method-btn').forEach(btn => {
        btn.addEventListener('click', () => selectPaymentMethod(btn.dataset.provider));
    });
}

function selectPaymentMethod(provider) {
    state.selectedPaymentProvider = provider;
    els.checkoutPaymentMethods?.querySelectorAll('.payment-method-btn').forEach(btn => {
        btn.classList.toggle('selected', btn.dataset.provider === provider);
    });
    updateCheckoutSummary();
}

async function processPayment() {
    if (!state.cart.length || !state.pubgId || !state.selectedPaymentProvider) {
        showToast('Заполните все поля', 'error');
        return;
    }

    const items = state.cart.map(item => ({
        product_id: item.product_id,
        quantity: item.custom_quantity || item.uc_amount,
    }));

    const basePrice = state.cart.reduce((sum, item) => sum + item.price_uah * item.quantity, 0);

    const orderData = {
        product_id: state.cart[0].product_id,
        pubg_id: state.pubgId,
        quantity: state.cart.reduce((sum, item) => sum + item.uc_amount * item.quantity, 0),
        tip: Math.round(basePrice * (state.tipPercent / 100) * 100) / 100,
        promo_code: state.promoCode,
        email: els.checkoutEmail?.value.trim() || null,
        user_id: getUserId(),
        items: items,
    };

    els.step4Pay.disabled = true;
    els.step4Pay.innerHTML = `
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

        // Create payment
        await createPaymentForOrder(order.id, state.selectedPaymentProvider);
    } catch (error) {
        showToast(error.message, 'error');
    } finally {
        els.step4Pay.disabled = false;
        els.step4Pay.innerHTML = `
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path>
            </svg>
            Оплатить
        `;
    }
}

async function createPaymentForOrder(orderId, provider) {
    try {
        showToast('Создание платежа...', 'info');

        const response = await fetch(`${API_BASE}/api/orders/${orderId}/pay`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ provider })
        });

        if (!response.ok) {
            const error = await response.json().catch(() => ({}));
            if (response.status === 503) {
                throw new Error(error.detail || 'Этот способ оплаты временно недоступен. Попробуйте другой.');
            }
            throw new Error(error.detail || 'Ошибка создания платежа');
        }

        const payment = await response.json();
        state.orderData.payment_url = payment.payment_url;
        state.orderData.payment_id = payment.payment_id;
        state.orderData.payment_provider = provider;

        // Close drawer and show status screen
        closeCheckoutDrawer();
        showStatusScreen(orderId);
    } catch (error) {
        showToast(error.message, 'error');
    }
}

function showStatusScreen(orderId) {
    showScreen('status-screen');

    if (state.orderData) {
        els.detailOrderId.textContent = `#${state.orderData.id}`;
        els.detailIdValue.textContent = state.pubgId;
        els.detailUc.textContent = `${state.orderData.quantity} UC`;
        els.detailAmount.textContent = `${formatPrice(state.orderData.total_amount)} ₴`;
        els.detailProvider.textContent = state.orderData.payment_provider?.toUpperCase() || '—';
    }
    els.statusSubtitle.textContent = `Заказ #${orderId}`;
    updateStatusUI(state.orderData?.status || 'pending');
    startStatusPolling(orderId);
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
        const icons = els.statusIcon.querySelectorAll('svg');
        icons.forEach(icon => icon.style.display = 'none');
        const currentIcon = els.statusIcon.querySelector(`.${config.iconClass}`);
        if (currentIcon) currentIcon.style.display = 'block';
    }

    els.statusTitle.textContent = config.title;
    els.statusDescription.textContent = config.desc;
    if (els.payBtn) els.payBtn.style.display = config.showPayBtn ? 'flex' : 'none';

    // Update progress tracker
    const statuses = ['pending', 'paid', 'delivering', 'delivered'];
    const currentIndex = statuses.indexOf(status);

    statuses.forEach((s, i) => {
        const stepEl = els.progressTracker?.querySelector(`.progress-step[data-step="${i + 1}"]`);
        if (!stepEl) return;
        stepEl.classList.remove('active', 'completed');
        if (i < currentIndex) stepEl.classList.add('completed');
        else if (i === currentIndex) stepEl.classList.add('active');
    });

    // Update timestamps
    const timeMap = { pending: '1', paid: '2', delivering: '3', delivered: '4' };
    const timeEl = timeMap[status] ? document.getElementById(`time-${timeMap[status]}`) : null;
    if (timeEl && (timeEl.textContent === '—' || !timeEl.textContent.trim())) {
        timeEl.textContent = new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
    }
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
        const userResponse = await fetch(`${baseUrl}/api/users/${userId}`);
        if (userResponse.ok) {
            const user = await userResponse.json();
            els.profileName.textContent = user.first_name || user.username || 'Игрок';
            els.profileId.textContent = `ID: ${userId}`;
        } else {
            els.profileName.textContent = 'Игрок';
            els.profileId.textContent = `ID: ${userId}`;
        }

        // Build referral link
        const botUsername = 'vendetta_uc_bot';
        const referralLink = `https://t.me/${botUsername}?startapp=ref_${userId}`;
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
        const response = await fetch(`${baseUrl}/api/orders/user/${userId}`);

        if (!response.ok) {
            els.orderHistory.innerHTML = '<div class="loading" style="text-align:center; padding: 40px;">Не удалось загрузить заказы</div>';
            return;
        }

        const orders = await response.json();

        if (!orders.length) {
            els.orderHistory.innerHTML = '<div class="loading" style="text-align:center; padding: 40px;">Заказов пока нет</div>';
            return;
        }

        els.orderHistory.innerHTML = orders.slice(0, 20).map(order => {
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
                        <div class="order-history-top">
                            <div class="order-history-id">Заказ #${order.id}</div>
                            <span class="order-history-status ${order.status}">${statusLabels[order.status] || order.status}</span>
                        </div>
                        <div class="order-history-bottom">
                            <span class="order-history-uc">${order.quantity} UC</span>
                            <span class="order-history-amount">${order.total_amount.toFixed(2)} ₴</span>
                            <span class="order-history-date">${new Date(order.created_at).toLocaleDateString('ru-RU')}</span>
                        </div>
                    </div>
                </div>
            `;
        }).join('');

    } catch (error) {
        console.error('Order history load error:', error);
        els.orderHistory.innerHTML = '<div class="loading" style="text-align:center; padding: 40px;">Ошибка загрузки</div>';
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

function getUserId() {
    try {
        return tg.initDataUnsafe?.user?.id || null;
    } catch (e) {
        return null;
    }
}

function showScreen(screenId) {
    document.querySelectorAll('.screen').forEach(screen => screen.classList.remove('active'));
    const target = document.getElementById(screenId);
    if (target) target.classList.add('active');

    // Update bottom nav
    const screenMap = {
        'catalog-screen': 'catalog',
        'profile-screen': 'profile',
        'status-screen': 'catalog',
        'payment-screen': 'catalog',
    };
    const navScreen = screenMap[screenId] || 'catalog';
    els.navButtons.forEach(btn => btn.classList.toggle('active', btn.dataset.screen === navScreen));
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
        toast.classList.add('removing');
        setTimeout(() => toast.remove(), 300);
    }, 4000);
}

function renderDemoCatalog() {
    state.products = [
        { id: 1, uc_amount: 325, name: '325 UC', description: '300 + 25 UC бонус', price_uah: 230, cost_uah: 170, profit_uah: 60, is_custom: false },
        { id: 2, uc_amount: 660, name: '660 UC', description: '600 + 60 UC бонус', price_uah: 460, cost_uah: 340, profit_uah: 120, is_custom: false },
        { id: 3, uc_amount: 1800, name: '1800 UC', description: '1500 + 300 UC бонус', price_uah: 1150, cost_uah: 850, profit_uah: 300, is_custom: false },
        { id: 4, uc_amount: 3850, name: '3850 UC', description: '3000 + 850 UC бонус', price_uah: 2300, cost_uah: 1700, profit_uah: 600, is_custom: false },
        { id: 5, uc_amount: 8100, name: '8100 UC', description: '6000 + 2100 UC бонус', price_uah: 4600, cost_uah: 3400, profit_uah: 1200, is_custom: false },
        { id: 6, uc_amount: 16200, name: '16200 UC', description: '12000 + 4200 UC бонус', price_uah: 9200, cost_uah: 6800, profit_uah: 2400, is_custom: false },
        { id: 7, uc_amount: 24300, name: '24300 UC', description: '18000 + 6300 UC бонус', price_uah: 13800, cost_uah: 10200, profit_uah: 3600, is_custom: false },
        { id: 8, uc_amount: 32400, name: '32400 UC', description: '24000 + 8400 UC бонус', price_uah: 18400, cost_uah: 13600, profit_uah: 4800, is_custom: false },
        { id: 9, uc_amount: 40500, name: '40500 UC', description: '30000 + 10500 UC бонус', price_uah: 23000, cost_uah: 17000, profit_uah: 6000, is_custom: false },
        { id: 10, uc_amount: 81000, name: '81000 UC', description: '60000 + 21000 UC бонус', price_uah: 46000, cost_uah: 34000, profit_uah: 12000, is_custom: false },
        { id: 11, uc_amount: 1000, name: 'Своё количество', description: 'Введите нужное количество UC (от 325 до 81000)', price_uah: 500, cost_uah: 375, profit_uah: 125, is_custom: true, min_uc: 325, max_uc: 81000 },
    ];
    renderPackages();
    updateCustomPricePreview();
    showToast('Демо-режим: тестовые цены', 'warning');
}

// PWA Installation
function checkPwaInstall() {
    window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault();
        state.deferredPrompt = e;
        if (els.pwaInstallBtn) els.pwaInstallBtn.classList.remove('hidden');
        if (els.pwaInstallBtnProfile) els.pwaInstallBtnProfile.classList.remove('hidden');
    });

    if (navigator.standalone === false && /iPhone|iPad|iPod/.test(navigator.userAgent)) {
        if (els.pwaInstallBtn) els.pwaInstallBtn.classList.remove('hidden');
        if (els.pwaInstallBtnProfile) els.pwaInstallBtnProfile.classList.remove('hidden');
    }
}

function promptPwaInstall() {
    if (state.deferredPrompt) {
        state.deferredPrompt.prompt();
        state.deferredPrompt.userChoice.then((choiceResult) => {
            if (choiceResult.outcome === 'accepted') {
                showToast('Приложение установлено!', 'success');
            }
            state.deferredPrompt = null;
            if (els.pwaInstallBtn) els.pwaInstallBtn.classList.add('hidden');
            if (els.pwaInstallBtnProfile) els.pwaInstallBtnProfile.classList.add('hidden');
        });
    } else if (/iPhone|iPad|iPod/.test(navigator.userAgent)) {
        showToast('Для установки: нажмите "Поделиться" → "На экран "Домой"', 'info');
    }
}

// Spinning animation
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

window.ucShop = { state, API_BASE };