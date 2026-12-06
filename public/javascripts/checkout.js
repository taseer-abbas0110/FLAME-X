
const checkoutForm = document.getElementById('checkout-form');
const checkoutItems = document.getElementById('checkout-items');
const checkoutTotal = document.getElementById('checkout-total');
const checkoutMessage = document.getElementById('checkout-message');
const placeOrderButton = document.getElementById('place-order-btn');

function getCart() {
    try {
        const savedCart = JSON.parse(
            localStorage.getItem('flameluxCart')
        );

        if (!Array.isArray(savedCart)) {
            return [];
        }

        return savedCart.filter(item => {
            return (
                item &&
                typeof item.size === 'number' &&
                Number.isInteger(item.size) &&
                item.size > 0 &&
                typeof item.price === 'number' &&
                Number.isSafeInteger(item.price) &&
                item.price >= 0 &&
                typeof item.quantity === 'number' &&
                Number.isInteger(item.quantity) &&
                item.quantity > 0
            );
        });

    } catch (error) {
        return [];
    }
}

function formatPrice(price) {
    return `PKR ${price.toLocaleString('en-PK')}`;
}

function displayCheckoutSummary() {
    const cart = getCart();

    checkoutItems.replaceChildren();

    if (cart.length === 0) {
        const emptyMessage = document.createElement('p');

        emptyMessage.className = 'checkout-empty';
        emptyMessage.textContent = 'Your cart is empty. Add a fireplace before checkout.';

        checkoutItems.appendChild(emptyMessage);

        checkoutTotal.textContent = formatPrice(0);
        placeOrderButton.disabled = true;

        return;
    }

    let total = 0;

    cart.forEach(item => {
        const itemTotal = item.price * item.quantity;

        total += itemTotal;

        const itemElement = document.createElement('div');
        itemElement.className = 'checkout-item';

        const description = document.createElement('span');
        description.textContent =
            `Fireplace — ${item.size} ft × ${item.quantity}`;

        const price = document.createElement('strong');
        price.textContent = formatPrice(itemTotal);

        itemElement.appendChild(description);
        itemElement.appendChild(price);

        checkoutItems.appendChild(itemElement);
    });

    checkoutTotal.textContent = formatPrice(total);
    placeOrderButton.disabled = false;
}

checkoutForm.addEventListener('submit', function(event) {
    event.preventDefault();

    checkoutMessage.textContent = '';

    if (!checkoutForm.reportValidity()) {
        return;
    }

    const cart = getCart();

    if (cart.length === 0) {
        checkoutMessage.textContent =
            'Your cart is empty. Please add a fireplace first.';
        return;
    }

    checkoutMessage.textContent =
        'Checkout details are valid, but order submission is not connected yet. Your information has not been sent or saved.';
});

displayCheckoutSummary();
