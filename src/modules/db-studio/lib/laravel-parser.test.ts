import { describe, expect, it } from "vitest";
import { parseLaravelMigrations, pluralize } from "./laravel-parser";
import { detectSchemaFormat } from "./schema-parser";
import { autoDetectFieldSpec } from "./mock-generator";

// Files concatenated in name order, as the "Mở thư mục" import does
const MIGRATIONS = `<?php

use Illuminate\\Database\\Migrations\\Migration;
use Illuminate\\Database\\Schema\\Blueprint;
use Illuminate\\Support\\Facades\\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::create('users', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->string('email')->unique();
            $table->timestamp('email_verified_at')->nullable();
            $table->string('password');
            $table->rememberToken();
            $table->timestamps();
        });

        Schema::create('sessions', function (Blueprint $table) {
            $table->string('id')->primary();
            $table->foreignId('user_id')->nullable()->index();
            $table->string('ip_address', 45)->nullable();
            $table->text('user_agent')->nullable();
            $table->longText('payload');
            $table->integer('last_activity')->index();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('users');
        Schema::dropIfExists('sessions');
    }
};

<?php
return new class extends Migration {
    public function up(): void
    {
        Schema::create('categories', function (Blueprint $table) {
            $table->id();
            $table->foreignId('parent_id')->nullable()->constrained('categories')->nullOnDelete();
            $table->string('slug', 120)->unique();
            $table->string('title');
            $table->unsignedInteger('position')->default(0);
            $table->timestamps();
        });

        Schema::create('posts', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('category_id')->constrained();
            $table->unsignedBigInteger('reviewer_id')->nullable();
            $table->foreign('reviewer_id')->references('id')->on('users');
            $table->string('title');
            $table->enum('status', ['draft', 'published', 'archived'])->default('draft');
            $table->decimal('price', 10, 2)->default(0);
            $table->json('meta')->nullable();
            $table->morphs('commentable');
            $table->softDeletes();
            $table->timestamps();
        });
    }
    public function down(): void { Schema::dropIfExists('posts'); }
};

<?php
return new class extends Migration {
    public function up(): void
    {
        Schema::table('posts', function (Blueprint $table) {
            $table->string('slug')->after('title');
            $table->text('title')->change();
            $table->renameColumn('meta', 'metadata');
            $table->dropColumn(['commentable_type', 'commentable_id']);
        });
        Schema::rename('categories', 'post_categories');
    }
    public function down(): void
    {
        Schema::table('posts', function (Blueprint $table) {
            $table->dropColumn('slug');
        });
    }
};
`;

describe("Laravel migration parser", () => {
  const model = parseLaravelMigrations(MIGRATIONS);
  const table = (name: string) => model.tables.find((t) => t.name === name)!;
  const column = (t: string, c: string) => table(t).columns.find((x) => x.name === c);

  it("is auto-detected", () => {
    expect(detectSchemaFormat(MIGRATIONS)).toBe("laravel");
  });

  it("reads only up() and applies migrations in order", () => {
    expect(model.tables.map((t) => t.name)).toEqual(["users", "sessions", "post_categories", "posts"]);
  });

  it("expands column helpers", () => {
    expect(table("users").columns.map((c) => c.name)).toEqual([
      "id", "name", "email", "email_verified_at", "password", "remember_token", "created_at", "updated_at",
    ]);
    expect(column("users", "id")).toMatchObject({ type: "BIGINT", isPrimary: true });
    expect(column("users", "email")?.isUnique).toBe(true);
    expect(column("users", "email_verified_at")?.isNullable).toBe(true);
    expect(column("sessions", "id")).toMatchObject({ type: "VARCHAR(255)", isPrimary: true });
    expect(column("sessions", "ip_address")?.type).toBe("VARCHAR(45)");
    expect(column("posts", "deleted_at")?.isNullable).toBe(true);
  });

  it("reads enums, decimals and later changes", () => {
    expect(column("posts", "status")?.enumValues).toEqual(["draft", "published", "archived"]);
    expect(column("posts", "price")?.type).toBe("DECIMAL(10,2)");
    expect(column("posts", "title")?.type).toBe("TEXT");
    expect(column("posts", "slug")).toBeDefined();
    expect(column("posts", "metadata")?.type).toBe("JSON");
    expect(column("posts", "meta")).toBeUndefined();
    expect(column("posts", "commentable_id")).toBeUndefined();
  });

  it("builds foreign keys from constrained(), foreign()->on() and table renames", () => {
    const rel = (src: string, c: string) => model.relations.find((r) => r.sourceTable === src && r.sourceColumn === c);
    expect(rel("posts", "user_id")).toMatchObject({ targetTable: "users", targetColumn: "id" });
    expect(rel("posts", "category_id")).toMatchObject({ targetTable: "post_categories" });
    expect(rel("posts", "reviewer_id")).toMatchObject({ targetTable: "users" });
    expect(rel("post_categories", "parent_id")).toMatchObject({ targetTable: "post_categories" });
    // foreignId()->index() without constrained() is not a real FK
    expect(rel("sessions", "user_id")).toBeUndefined();
  });

  it("feeds sensible mock data types", () => {
    const specs = autoDetectFieldSpec(table("users"), model);
    const type = (n: string) => specs.find((s) => s.name === n)?.type;
    expect(type("id")).toBe("id");
    expect(type("password")).toBe("password_hash");
    expect(type("remember_token")).toBe("token");
    expect(type("created_at")).toBe("created_at");
  });

  it("pluralizes like Laravel for common names", () => {
    expect(pluralize("category")).toBe("categories");
    expect(pluralize("user")).toBe("users");
    expect(pluralize("blog_post")).toBe("blog_posts");
    expect(pluralize("address")).toBe("addresses");
    expect(pluralize("person")).toBe("people");
  });
});
