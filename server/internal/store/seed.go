package store

import (
	"context"
	"fmt"

	"golang.org/x/crypto/bcrypt"

	"onlineorders/server/internal/domain"
)

func (s *Store) Seed(ctx context.Context, adminUsername, adminPassword string) error {
	if adminUsername != "" {
		hash, err := bcrypt.GenerateFromPassword([]byte(adminPassword), bcrypt.DefaultCost)
		if err != nil {
			return fmt.Errorf("hash admin password: %w", err)
		}
		if _, err := s.DB.Exec(ctx, `
			INSERT INTO staff_users(id, username, password_hash, name, role)
			VALUES ($1, $2, $3, '店长', 'admin')
			ON CONFLICT (username) DO NOTHING
		`, newID("staff"), adminUsername, string(hash)); err != nil {
			return fmt.Errorf("seed admin: %w", err)
		}
	}

	var count int
	if err := s.DB.QueryRow(ctx, `SELECT COUNT(*) FROM categories`).Scan(&count); err != nil {
		return fmt.Errorf("count categories: %w", err)
	}
	if count > 0 {
		return nil
	}

	categories := []domain.Category{
		{ID: "c1", Name: "招牌推荐", Icon: "🔥", Sort: 1},
		{ID: "c2", Name: "热菜", Icon: "🍳", Sort: 2},
		{ID: "c3", Name: "凉菜", Icon: "🥗", Sort: 3},
		{ID: "c4", Name: "主食", Icon: "🍚", Sort: 4},
		{ID: "c5", Name: "汤品", Icon: "🍲", Sort: 5},
		{ID: "c6", Name: "饮品", Icon: "🥤", Sort: 6},
	}
	dishes := seedDishes()
	tables := []domain.TableInput{
		{No: "A01", Seats: 2, Zone: "大厅"},
		{No: "A02", Seats: 4, Zone: "大厅"},
		{No: "A03", Seats: 2, Zone: "大厅"},
		{No: "A04", Seats: 4, Zone: "大厅"},
		{No: "A05", Seats: 4, Zone: "大厅"},
		{No: "A06", Seats: 6, Zone: "大厅"},
		{No: "B01", Seats: 4, Zone: "靠窗"},
		{No: "B02", Seats: 4, Zone: "靠窗"},
		{No: "B03", Seats: 2, Zone: "靠窗"},
		{No: "B04", Seats: 6, Zone: "包间"},
	}

	tx, err := s.DB.Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin seed: %w", err)
	}
	defer tx.Rollback(ctx)

	for _, category := range categories {
		if _, err := tx.Exec(ctx, `INSERT INTO categories(id, name, icon, sort) VALUES ($1,$2,$3,$4)`,
			category.ID, category.Name, category.Icon, category.Sort); err != nil {
			return fmt.Errorf("seed category %s: %w", category.ID, err)
		}
	}
	for _, dish := range dishes {
		if _, err := tx.Exec(ctx, `
			INSERT INTO dishes(id, category_id, name, description, price_cents, image_url, emoji, color, tags, spec_groups, status, sold_out, sort)
			VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10::jsonb,'on',false,$11)
		`, dish.ID, dish.CategoryID, dish.Name, dish.Description, dish.PriceCents, dish.ImageURL,
			dish.Emoji, dish.Color, string(marshalJSON(dish.Tags)), string(marshalJSON(dish.SpecGroups)), dish.Sort); err != nil {
			return fmt.Errorf("seed dish %s: %w", dish.ID, err)
		}
	}
	for _, table := range tables {
		if _, err := tx.Exec(ctx, `INSERT INTO dining_tables(no, seats, zone) VALUES ($1,$2,$3)`,
			table.No, table.Seats, table.Zone); err != nil {
			return fmt.Errorf("seed table %s: %w", table.No, err)
		}
	}
	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("commit seed: %w", err)
	}
	return nil
}

func seedDishes() []domain.Dish {
	return []domain.Dish{
		seedDish("d1", "c1", "招牌红烧肉", "五花肉慢炖两小时，肥而不腻，配米饭一绝", 3800, "🍖", "#FDE7E1", []string{"招牌", "下饭"}, []domain.SpecGroup{seedPortion(1000)}, 1),
		seedDish("d2", "c1", "宫保鸡丁", "鸡腿肉配花生米，酸甜微辣，经典川味", 3200, "🍗", "#FFEAD5", []string{"香辣", "人气"}, []domain.SpecGroup{seedHeat(), seedPortion(800)}, 2),
		seedDish("d3", "c1", "酸菜鱼", "现杀黑鱼片，酸爽开胃，汤底可拌饭", 5800, "🐟", "#E4EEF9", []string{"招牌", "两人份"}, []domain.SpecGroup{seedPortion(1800), seedAddon()}, 3),
		seedDish("d4", "c1", "小满牛肉煲", "牛腩炖萝卜，暖胃浓香，冬日首选", 6800, "🥘", "#F3E8DC", []string{"暖胃", "招牌"}, []domain.SpecGroup{seedPortion(2000), seedAddon()}, 4),
		seedDish("d5", "c2", "蒜蓉西兰花", "现炒蒜香，清爽解腻", 2200, "🥦", "#E4F3E8", []string{"清淡", "时蔬"}, nil, 1),
		seedDish("d6", "c2", "干锅花菜", "有机花菜配五花肉，锅气十足", 2600, "🌶️", "#FDE7E1", []string{"下饭", "微辣"}, []domain.SpecGroup{seedHeat()}, 2),
		seedDish("d7", "c2", "麻婆豆腐", "嫩豆腐配牛肉末，麻辣鲜香", 2400, "🍲", "#FDE7E1", []string{"川味", "下饭"}, []domain.SpecGroup{seedHeat()}, 3),
		seedDish("d8", "c2", "糖醋里脊", "外酥里嫩，酸甜适口，小朋友最爱", 3600, "🍤", "#FFF3D6", []string{"酸甜", "儿童"}, []domain.SpecGroup{seedPortion(1000)}, 4),
		seedDish("d9", "c2", "青椒肉丝", "家常小炒，青椒脆嫩肉丝滑", 2800, "🫑", "#E4F3E8", []string{"家常"}, []domain.SpecGroup{seedHeat()}, 5),
		seedDish("d10", "c3", "口水鸡", "散养鸡腿肉，红油麻辣，花生碎提香", 2600, "🍗", "#FDE7E1", []string{"麻辣", "凉菜"}, []domain.SpecGroup{seedHeat()}, 1),
		seedDish("d11", "c3", "拍黄瓜", "现拍脆黄瓜，蒜香清爽", 1200, "🥒", "#E4F3E8", []string{"清爽", "低卡"}, nil, 2),
		seedDish("d12", "c3", "凉拌木耳", "黑木耳配彩椒，爽脆开胃", 1600, "🥗", "#F3E8DC", []string{"爽口"}, nil, 3),
		seedDish("d13", "c4", "米饭", "东北五常大米，现蒸", 300, "🍚", "#FFF8E8", []string{"必点"}, nil, 1),
		seedDish("d14", "c4", "蛋炒饭", "粒粒分明，锅气十足", 1600, "🍳", "#FFF3D6", []string{"管饱"}, []domain.SpecGroup{seedAddon()}, 2),
		seedDish("d15", "c4", "手工水饺", "猪肉白菜馅，现包现煮，12 只", 2200, "🥟", "#FFF8E8", []string{"手工", "管饱"}, []domain.SpecGroup{seedAddon()}, 3),
		seedDish("d16", "c5", "紫菜蛋花汤", "清淡家常，饭前暖胃", 1600, "🥣", "#E4EEF9", []string{"清淡"}, nil, 1),
		seedDish("d17", "c5", "番茄牛腩汤", "番茄慢炖牛腩，酸甜浓郁", 2800, "🍅", "#FDE7E1", []string{"浓郁", "暖胃"}, nil, 2),
		seedDish("d18", "c6", "冰柠茶", "手打柠檬，冰爽解腻", 1200, "🧋", "#E4F3E8", []string{"冰镇", "解腻"}, []domain.SpecGroup{seedSugar()}, 1),
		seedDish("d19", "c6", "酸梅汤", "古法熬制，冰镇后风味更佳", 1000, "🥤", "#F3E8DC", []string{"冰镇", "解腻"}, nil, 2),
		seedDish("d20", "c6", "鲜榨橙汁", "当日鲜橙现榨，不加水", 1600, "🍊", "#FFEAD5", []string{"鲜榨"}, nil, 3),
	}
}

func seedDish(id, categoryID, name, description string, price int64, emoji, color string, tags []string, specs []domain.SpecGroup, sort int) domain.Dish {
	return domain.Dish{
		ID: id, CategoryID: categoryID, Name: name, Description: description,
		PriceCents: price, Emoji: emoji, Color: color, Tags: tags,
		SpecGroups: specs, Status: "on", SoldOut: false, Sort: sort,
	}
}

func seedHeat() domain.SpecGroup {
	return domain.SpecGroup{
		ID: "g_heat", Name: "辣度", Type: "single", Required: true, Max: 1,
		Options: []domain.SpecOption{
			{ID: "o_none", Name: "不辣"},
			{ID: "o_mild", Name: "微辣"},
			{ID: "o_medium", Name: "中辣"},
			{ID: "o_hot", Name: "特辣"},
		},
	}
}

func seedPortion(largeDelta int64) domain.SpecGroup {
	return domain.SpecGroup{
		ID: "g_portion", Name: "份量", Type: "single", Required: true, Max: 1,
		Options: []domain.SpecOption{
			{ID: "o_small", Name: "小份"},
			{ID: "o_large", Name: "大份", PriceDeltaCents: largeDelta},
		},
	}
}

func seedAddon() domain.SpecGroup {
	return domain.SpecGroup{
		ID: "g_addon", Name: "加料", Type: "multi", Required: false, Max: 3,
		Options: []domain.SpecOption{
			{ID: "o_egg", Name: "加蛋", PriceDeltaCents: 300},
			{ID: "o_meat", Name: "加肉", PriceDeltaCents: 800},
			{ID: "o_noodle", Name: "加面", PriceDeltaCents: 200},
			{ID: "o_veg", Name: "加青菜", PriceDeltaCents: 300},
		},
	}
}

func seedSugar() domain.SpecGroup {
	return domain.SpecGroup{
		ID: "g_sugar", Name: "甜度", Type: "single", Required: true, Max: 1,
		Options: []domain.SpecOption{
			{ID: "o_less", Name: "少糖"},
			{ID: "o_normal", Name: "正常糖"},
			{ID: "o_none_sugar", Name: "无糖"},
		},
	}
}
