
document.addEventListener('DOMContentLoaded', () => {
    const form = document.getElementById('tracking-form');
    const button = document.getElementById('track-order-btn');
    const message = document.getElementById('tracking-message');
    const result = document.getElementById('tracking-result');

    const orderNumberInput = document.getElementById('order-number');
    const phoneInput = document.getElementById('phone');

    // First, check whether an order number was supplied in the URL
    const urlParams = new URLSearchParams(window.location.search);
    const urlOrderNumber = urlParams.get('orderNumber');

    // Otherwise, retrieve the latest saved order number
    try {
        if (
            urlOrderNumber &&
            /^FL-\d{8}-[A-F0-9]{12}$/i.test(urlOrderNumber)
        ) {
            orderNumberInput.value = urlOrderNumber.toUpperCase();

        } else {
            const savedOrderNumber = localStorage.getItem(
                'flamelux.latestOrderNumber'
            );

            if (
                savedOrderNumber &&
                /^FL-\d{8}-[A-F0-9]{12}$/i.test(savedOrderNumber)
            ) {
                orderNumberInput.value = savedOrderNumber;
            }
        }
    } catch (error) {
        console.warn('Could not retrieve saved order number.');
    }

    function formatPKR(amount) {
        return 'Rs. ' + Number(amount).toLocaleString('en-PK', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        });
    }

    function formatStatus(status) {
        const labels = {
            pending: 'Pending Confirmation',
            confirmed: 'Confirmed',
            processing: 'Processing',
            shipped: 'Shipped',
            delivered: 'Delivered',
            cancelled: 'Cancelled',
            returned: 'Returned',

            deposit_paid: 'Deposit Paid',
            paid: 'Paid',
            failed: 'Failed',
            refunded: 'Refunded',

            bank_transfer: 'Bank Transfer',
            online_card: 'Online Card',
            cod: 'Cash on Delivery'
        };

        return labels[status] || status;
    }

    function showMessage(text, type) {
        message.textContent = text;
        message.className = 'tracking-message ' + type;
    }

    function displayOrder(order) {
        document.getElementById('result-order-number').textContent =
            order.orderNumber;

        const orderDate = new Date(order.createdAt);

        document.getElementById('result-order-date').textContent =
            Number.isNaN(orderDate.getTime())
                ? 'Unavailable'
                : orderDate.toLocaleString('en-PK');

        document.getElementById('result-order-status').textContent =
            formatStatus(order.orderStatus);

        document.getElementById('result-payment-method').textContent =
            formatStatus(order.paymentMethod);

        document.getElementById('result-payment-status').textContent =
            formatStatus(order.paymentStatus);

        document.getElementById('result-subtotal').textContent =
            formatPKR(order.subtotal);

        document.getElementById('result-delivery-fee').textContent =
            formatPKR(order.deliveryFee);

        document.getElementById('result-total').textContent =
            formatPKR(order.totalAmount);

        result.hidden = false;
    }

    form.addEventListener('submit', async (event) => {
        event.preventDefault();

        result.hidden = true;
        showMessage('', '');

        const orderNumber = orderNumberInput.value.trim().toUpperCase();
        const phone = phoneInput.value.trim();

        if (!/^FL-\d{8}-[A-F0-9]{12}$/.test(orderNumber)) {
            showMessage(
                'Please enter a valid FlameLux order number.',
                'error'
            );
            return;
        }

        if (!/^03[0-9]{9}$/.test(phone)) {
            showMessage(
                'Please enter a valid 11-digit Pakistani mobile number.',
                'error'
            );
            return;
        }

        button.disabled = true;
        button.textContent = 'Checking...';

        try {
            const response = await fetch('/track-order/api', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    orderNumber,
                    phone
                })
            });

            const data = await response.json();

            if (!response.ok) {
                throw new Error(
                    data.message || 'Unable to find your order.'
                );
            }

            displayOrder(data.order);

            showMessage(
                'Your order details have been found.',
                'success'
            );

        } catch (error) {
            showMessage(
                error.message || 'Something went wrong. Please try again.',
                'error'
            );

        } finally {
            button.disabled = false;
            button.textContent = 'Track Order';
        }
    });
});