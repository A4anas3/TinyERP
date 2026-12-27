package main

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"strings"
	"sync"
	"time"

	"go.mau.fi/whatsmeow"
	"go.mau.fi/whatsmeow/types"
	"go.mau.fi/whatsmeow/types/events"
)

const maxTrackedDeliveries = 2000

// deliveryTracker remembers how far recent API messages got. It is memory only: after a restart
// older messages are unknown.
type deliveryTracker struct {
	mu     sync.Mutex
	status map[string]string
	order  []string
}

var deliveries = &deliveryTracker{status: map[string]string{}}

// start is called before sending, because a receipt can arrive before the send call returns.
func (t *deliveryTracker) start(id string) {
	t.mu.Lock()
	defer t.mu.Unlock()
	t.status[id] = "sent"
	t.order = append(t.order, id)
	if len(t.order) > maxTrackedDeliveries {
		delete(t.status, t.order[0])
		t.order = t.order[1:]
	}
}

func (t *deliveryTracker) set(id, status string) {
	t.mu.Lock()
	defer t.mu.Unlock()
	current, known := t.status[id]
	// Receipts can arrive out of order. "read" is final.
	if known && current != "read" {
		t.status[id] = status
	}
}

func (t *deliveryTracker) get(id string) (string, bool) {
	t.mu.Lock()
	defer t.mu.Unlock()
	status, known := t.status[id]
	return status, known
}

func (t *deliveryTracker) onReceipt(receipt *events.Receipt) {
	if receipt.IsFromMe {
		return // Another device of the sender, not the recipient.
	}
	status := ""
	switch receipt.Type {
	case types.ReceiptTypeDelivered:
		status = "delivered"
	case types.ReceiptTypeRead, types.ReceiptTypePlayed:
		status = "read"
	default:
		return
	}
	for _, id := range receipt.MessageIDs {
		t.set(string(id), status)
	}
}

// messageStatusHandler answers GET /api/message/status?id=<message_id>.
func messageStatusHandler(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	status, known := deliveries.get(r.URL.Query().Get("id"))
	if !known {
		status = "unknown"
		w.WriteHeader(http.StatusNotFound)
	}
	json.NewEncoder(w).Encode(map[string]string{"status": status})
}

// isOnWhatsApp stops a send to a number without an account, which WhatsApp would drop silently.
func isOnWhatsApp(client *whatsmeow.Client, phone string) (bool, error) {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	results, err := client.IsOnWhatsApp(ctx, []string{"+" + strings.TrimPrefix(phone, "+")})
	if err != nil {
		return false, fmt.Errorf("number lookup failed: %w", err)
	}
	return len(results) > 0 && results[0].IsIn, nil
}
