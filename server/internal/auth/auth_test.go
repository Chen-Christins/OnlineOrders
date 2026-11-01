package auth

import (
	"testing"

	"onlineorders/server/internal/domain"
)

func TestIssueAndParse(t *testing.T) {
	manager := NewManager("test-secret")
	user := domain.StaffUser{ID: "staff_1", Username: "admin", Name: "店长", Role: "admin"}
	token, err := manager.Issue(user)
	if err != nil {
		t.Fatal(err)
	}
	claims, err := manager.Parse(token)
	if err != nil {
		t.Fatal(err)
	}
	if claims.StaffID != user.ID || claims.Role != "admin" {
		t.Fatalf("unexpected claims: %+v", claims)
	}
}

func TestParseWrongSecret(t *testing.T) {
	token, err := NewManager("secret-a").Issue(domain.StaffUser{ID: "staff_1"})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := NewManager("secret-b").Parse(token); err == nil {
		t.Fatal("expected signature error")
	}
}
