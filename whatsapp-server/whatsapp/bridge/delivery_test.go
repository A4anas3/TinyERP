package main

import (
	"fmt"
	"net/http"
	"net/http/httptest"
	"testing"

	"go.mau.fi/whatsmeow/types"
	"go.mau.fi/whatsmeow/types/events"
)

func receipt(kind types.ReceiptType, fromMe bool, id string) *events.Receipt {
	r := &events.Receipt{Type: kind, MessageIDs: []types.MessageID{types.MessageID(id)}}
	r.IsFromMe = fromMe
	return r
}

func TestDeliveryReceipts(t *testing.T) {
	tracker := &deliveryTracker{status: map[string]string{}}
	want := func(expected string) {
		t.Helper()
		if got, _ := tracker.get("A"); got != expected {
			t.Fatalf("got %q, want %q", got, expected)
		}
	}
	tracker.onReceipt(receipt(types.ReceiptTypeDelivered, false, "A"))
	want("") // not sent through this API
	tracker.start("A")
	want("sent")
	tracker.onReceipt(receipt(types.ReceiptTypeDelivered, true, "A"))
	want("sent") // our own other device
	tracker.onReceipt(receipt(types.ReceiptTypeDelivered, false, "A"))
	want("delivered")
	tracker.onReceipt(receipt(types.ReceiptTypeRead, false, "A"))
	tracker.onReceipt(receipt(types.ReceiptTypeDelivered, false, "A"))
	want("read")
	for i := 0; i < maxTrackedDeliveries; i++ {
		tracker.start(fmt.Sprint(i))
	}
	if _, known := tracker.get("A"); known {
		t.Fatal("old messages must be dropped")
	}
}

func TestMessageStatusUnknown(t *testing.T) {
	rec := httptest.NewRecorder()
	messageStatusHandler(rec, httptest.NewRequest(http.MethodGet, "/api/message/status?id=nope", nil))
	if rec.Code != http.StatusNotFound {
		t.Fatalf("got %d", rec.Code)
	}
}
