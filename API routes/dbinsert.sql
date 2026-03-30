-- ============================================================================
-- INVENTARIO2 - SCRIPT COMPLETO CORREGIDO
-- PostgreSQL
--
-- Módulos:
--   - inventory: inventario real (catálogos, stock, movimientos, documentos)
--   - sales: ventas, tickets, pagos y comandas
--   - shared: utilidades comunes
--
-- Importante:
--   Este script borra los schemas y recrea todo desde cero.
--   Úsalo solo para un rebuild limpio o para documentación.
-- ============================================================================

-- ============================================================================
-- DROP SCHEMAS
-- ============================================================================
DROP SCHEMA IF EXISTS sales CASCADE;
DROP SCHEMA IF EXISTS inventory CASCADE;
DROP SCHEMA IF EXISTS shared CASCADE;

-- ============================================================================
-- CREATE SCHEMAS
-- ============================================================================
CREATE SCHEMA shared;
CREATE SCHEMA inventory;
CREATE SCHEMA sales;

-- ============================================================================
-- SHARED UTILITIES
-- ============================================================================

CREATE OR REPLACE FUNCTION shared.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- INVENTORY
-- ============================================================================

-- --------------------------------------------------------------------------
-- Companies
-- --------------------------------------------------------------------------
CREATE TABLE inventory.companies (
    id SERIAL PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    nit VARCHAR(50),
    phone VARCHAR(20),
    email VARCHAR(255),
    address TEXT,
    city VARCHAR(100),
    country VARCHAR(100),
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_companies_name UNIQUE (name)
);

CREATE INDEX idx_companies_active ON inventory.companies(active);

-- --------------------------------------------------------------------------
-- Locations (sucursales / locales)
-- --------------------------------------------------------------------------
CREATE TABLE inventory.locations (
    id SERIAL PRIMARY KEY,
    company_id INT NOT NULL REFERENCES inventory.companies(id),
    code VARCHAR(50) NOT NULL,
    name VARCHAR(255) NOT NULL,
    address TEXT,
    phone VARCHAR(20),
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_locations_company_code UNIQUE (company_id, code),
    CONSTRAINT uq_locations_company_name UNIQUE (company_id, name)
);

CREATE INDEX idx_locations_company ON inventory.locations(company_id);
CREATE INDEX idx_locations_active ON inventory.locations(active);

-- --------------------------------------------------------------------------
-- Categories
-- --------------------------------------------------------------------------
CREATE TABLE inventory.categories (
    id SERIAL PRIMARY KEY,
    company_id INT NOT NULL REFERENCES inventory.companies(id),
    code VARCHAR(50) NOT NULL,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_categories_company_code UNIQUE (company_id, code),
    CONSTRAINT uq_categories_company_name UNIQUE (company_id, name)
);

CREATE INDEX idx_categories_company ON inventory.categories(company_id);
CREATE INDEX idx_categories_active ON inventory.categories(active);

-- --------------------------------------------------------------------------
-- Units of Measure
-- --------------------------------------------------------------------------
CREATE TABLE inventory.units_measure (
    id SERIAL PRIMARY KEY,
    code VARCHAR(50) NOT NULL,
    name VARCHAR(255) NOT NULL,
    abbreviation VARCHAR(10),
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_units_measure_code UNIQUE (code),
    CONSTRAINT uq_units_measure_name UNIQUE (name)
);

CREATE INDEX idx_units_measure_active ON inventory.units_measure(active);

-- --------------------------------------------------------------------------
-- Warehouses
-- --------------------------------------------------------------------------
CREATE TABLE inventory.warehouses (
    id SERIAL PRIMARY KEY,
    company_id INT NOT NULL REFERENCES inventory.companies(id),
    location_id INT NOT NULL REFERENCES inventory.locations(id),
    code VARCHAR(50) NOT NULL,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_warehouses_company_location_code UNIQUE (company_id, location_id, code),
    CONSTRAINT uq_warehouses_company_location_name UNIQUE (company_id, location_id, name)
);

CREATE INDEX idx_warehouses_company ON inventory.warehouses(company_id);
CREATE INDEX idx_warehouses_location ON inventory.warehouses(location_id);
CREATE INDEX idx_warehouses_active ON inventory.warehouses(active);

-- --------------------------------------------------------------------------
-- Warehouse locations / sublocations
-- --------------------------------------------------------------------------
CREATE TABLE inventory.warehouse_locations (
    id SERIAL PRIMARY KEY,
    warehouse_id INT NOT NULL REFERENCES inventory.warehouses(id) ON DELETE CASCADE,
    code VARCHAR(50) NOT NULL,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_warehouse_locations_warehouse_code UNIQUE (warehouse_id, code),
    CONSTRAINT uq_warehouse_locations_warehouse_name UNIQUE (warehouse_id, name)
);

CREATE INDEX idx_warehouse_locations_warehouse ON inventory.warehouse_locations(warehouse_id);
CREATE INDEX idx_warehouse_locations_active ON inventory.warehouse_locations(active);

-- --------------------------------------------------------------------------
-- Products
-- --------------------------------------------------------------------------
CREATE TABLE inventory.products (
    id SERIAL PRIMARY KEY,
    company_id INT NOT NULL REFERENCES inventory.companies(id),
    code VARCHAR(50) NOT NULL,
    sku VARCHAR(80) NOT NULL,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    category_id INT REFERENCES inventory.categories(id),
    unit_measure_id INT REFERENCES inventory.units_measure(id),
    price DECIMAL(15, 2) NOT NULL DEFAULT 0,
    cost DECIMAL(15, 2) NOT NULL DEFAULT 0,
    track_stock BOOLEAN NOT NULL DEFAULT TRUE,
    is_out_of_stock BOOLEAN NOT NULL DEFAULT FALSE,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_products_company_code UNIQUE (company_id, code),
    CONSTRAINT uq_products_company_sku UNIQUE (company_id, sku)
);

CREATE INDEX idx_products_company ON inventory.products(company_id);
CREATE INDEX idx_products_category ON inventory.products(category_id);
CREATE INDEX idx_products_unit_measure ON inventory.products(unit_measure_id);
CREATE INDEX idx_products_active ON inventory.products(active);
CREATE INDEX idx_products_stock_flag ON inventory.products(is_out_of_stock);

-- --------------------------------------------------------------------------
-- Stock
-- Stock por producto y almacén
-- --------------------------------------------------------------------------
CREATE TABLE inventory.stock (
    id SERIAL PRIMARY KEY,
    company_id INT NOT NULL REFERENCES inventory.companies(id),
    location_id INT NOT NULL REFERENCES inventory.locations(id),
    warehouse_id INT NOT NULL REFERENCES inventory.warehouses(id),
    product_id INT NOT NULL REFERENCES inventory.products(id),
    quantity DECIMAL(15, 4) NOT NULL DEFAULT 0,
    min_quantity DECIMAL(15, 4) NOT NULL DEFAULT 0,
    max_quantity DECIMAL(15, 4),
    last_counted_at TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_stock_company_warehouse_product UNIQUE (company_id, warehouse_id, product_id),
    CONSTRAINT ck_stock_quantity_non_negative CHECK (quantity >= 0),
    CONSTRAINT ck_stock_min_quantity_non_negative CHECK (min_quantity >= 0),
    CONSTRAINT ck_stock_max_quantity_non_negative CHECK (max_quantity IS NULL OR max_quantity >= 0)
);

CREATE INDEX idx_stock_company ON inventory.stock(company_id);
CREATE INDEX idx_stock_location ON inventory.stock(location_id);
CREATE INDEX idx_stock_warehouse ON inventory.stock(warehouse_id);
CREATE INDEX idx_stock_product ON inventory.stock(product_id);

-- --------------------------------------------------------------------------
-- Movement types
-- --------------------------------------------------------------------------
CREATE TABLE inventory.movement_types (
    id SERIAL PRIMARY KEY,
    code VARCHAR(50) NOT NULL,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    movement_direction VARCHAR(10) NOT NULL,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_movement_types_code UNIQUE (code),
    CONSTRAINT ck_movement_direction CHECK (movement_direction IN ('IN', 'OUT'))
);

CREATE INDEX idx_movement_types_active ON inventory.movement_types(active);

-- --------------------------------------------------------------------------
-- Adjustment reasons
-- --------------------------------------------------------------------------
CREATE TABLE inventory.adjustment_reasons (
    id SERIAL PRIMARY KEY,
    code VARCHAR(50) NOT NULL,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    adjustment_direction VARCHAR(10) NOT NULL,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_adjustment_reasons_code UNIQUE (code),
    CONSTRAINT ck_adjustment_direction CHECK (adjustment_direction IN ('IN', 'OUT'))
);

CREATE INDEX idx_adjustment_reasons_active ON inventory.adjustment_reasons(active);

-- --------------------------------------------------------------------------
-- Movements (kardex)
-- --------------------------------------------------------------------------
CREATE TABLE inventory.movements (
    id SERIAL PRIMARY KEY,
    company_id INT NOT NULL REFERENCES inventory.companies(id),
    location_id INT NOT NULL REFERENCES inventory.locations(id),
    warehouse_id INT NOT NULL REFERENCES inventory.warehouses(id),
    product_id INT NOT NULL REFERENCES inventory.products(id),
    movement_type_id INT NOT NULL REFERENCES inventory.movement_types(id),
    quantity DECIMAL(15, 4) NOT NULL,
    balance_before DECIMAL(15, 4) NOT NULL,
    balance_after DECIMAL(15, 4) NOT NULL,
    reference VARCHAR(255),
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    CONSTRAINT ck_movements_quantity_positive CHECK (quantity > 0),
    CONSTRAINT ck_movements_balance_non_negative CHECK (balance_after >= 0)
);

CREATE INDEX idx_movements_company ON inventory.movements(company_id);
CREATE INDEX idx_movements_location ON inventory.movements(location_id);
CREATE INDEX idx_movements_warehouse ON inventory.movements(warehouse_id);
CREATE INDEX idx_movements_product ON inventory.movements(product_id);
CREATE INDEX idx_movements_type ON inventory.movements(movement_type_id);
CREATE INDEX idx_movements_created ON inventory.movements(created_at);

-- --------------------------------------------------------------------------
-- Operation documents (entradas / salidas operativas)
-- --------------------------------------------------------------------------
CREATE TABLE inventory.operation_documents (
    id SERIAL PRIMARY KEY,
    company_id INT NOT NULL REFERENCES inventory.companies(id),
    location_id INT NOT NULL REFERENCES inventory.locations(id),
    warehouse_id INT NOT NULL REFERENCES inventory.warehouses(id),
    document_number VARCHAR(50) NOT NULL,
    operation_type VARCHAR(10) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'DRAFT',
    reference VARCHAR(255),
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    confirmed_at TIMESTAMP WITH TIME ZONE,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_operation_documents_company_number UNIQUE (company_id, document_number),
    CONSTRAINT ck_operation_type CHECK (operation_type IN ('ENTRY', 'EXIT')),
    CONSTRAINT ck_operation_status CHECK (status IN ('DRAFT', 'CONFIRMED', 'CANCELLED'))
);

CREATE INDEX idx_operation_documents_company ON inventory.operation_documents(company_id);
CREATE INDEX idx_operation_documents_location ON inventory.operation_documents(location_id);
CREATE INDEX idx_operation_documents_warehouse ON inventory.operation_documents(warehouse_id);
CREATE INDEX idx_operation_documents_status ON inventory.operation_documents(status);

CREATE TABLE inventory.operation_document_items (
    id SERIAL PRIMARY KEY,
    document_id INT NOT NULL REFERENCES inventory.operation_documents(id) ON DELETE CASCADE,
    product_id INT NOT NULL REFERENCES inventory.products(id),
    quantity DECIMAL(15, 4) NOT NULL,
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    CONSTRAINT ck_operation_document_items_quantity_positive CHECK (quantity > 0)
);

CREATE INDEX idx_operation_document_items_document ON inventory.operation_document_items(document_id);
CREATE INDEX idx_operation_document_items_product ON inventory.operation_document_items(product_id);

-- ============================================================================
-- SALES
-- ============================================================================

-- --------------------------------------------------------------------------
-- Sales settings
-- --------------------------------------------------------------------------
CREATE TABLE sales.sales_settings (
    id SERIAL PRIMARY KEY,
    company_id INT NOT NULL REFERENCES inventory.companies(id),
    tax_rate DECIMAL(5, 2) NOT NULL DEFAULT 0,
    payment_methods VARCHAR(500) NOT NULL DEFAULT 'CASH,QR,CARD',
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_sales_settings_company UNIQUE (company_id)
);

CREATE INDEX idx_sales_settings_company ON sales.sales_settings(company_id);

-- --------------------------------------------------------------------------
-- Vendors
-- --------------------------------------------------------------------------
CREATE TABLE sales.vendors (
    id SERIAL PRIMARY KEY,
    company_id INT NOT NULL REFERENCES inventory.companies(id),
    name VARCHAR(255) NOT NULL,
    email VARCHAR(255),
    phone VARCHAR(20),
    is_waiter BOOLEAN NOT NULL DEFAULT TRUE,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_vendors_company_name UNIQUE (company_id, name)
);

CREATE INDEX idx_vendors_company ON sales.vendors(company_id);
CREATE INDEX idx_vendors_active ON sales.vendors(active);

-- --------------------------------------------------------------------------
-- Customers
-- --------------------------------------------------------------------------
CREATE TABLE sales.customers (
    id SERIAL PRIMARY KEY,
    company_id INT NOT NULL REFERENCES inventory.companies(id),
    name VARCHAR(255) NOT NULL,
    phone VARCHAR(20),
    email VARCHAR(255),
    address TEXT,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_customers_company ON sales.customers(company_id);
CREATE INDEX idx_customers_active ON sales.customers(active);

-- --------------------------------------------------------------------------
-- Command stations (KITCHEN, BAR, ...)
-- --------------------------------------------------------------------------
CREATE TABLE sales.command_stations (
    id SERIAL PRIMARY KEY,
    company_id INT NOT NULL REFERENCES inventory.companies(id),
    code VARCHAR(50) NOT NULL,
    name VARCHAR(255) NOT NULL,
    station_type VARCHAR(20) NOT NULL,
    description TEXT,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_command_stations_company_code UNIQUE (company_id, code),
    CONSTRAINT uq_command_stations_company_name UNIQUE (company_id, name),
    CONSTRAINT ck_station_type CHECK (station_type IN ('KITCHEN', 'BAR', 'OTHER'))
);

CREATE INDEX idx_command_stations_company ON sales.command_stations(company_id);
CREATE INDEX idx_command_stations_active ON sales.command_stations(active);
CREATE INDEX idx_command_stations_type ON sales.command_stations(station_type);

-- --------------------------------------------------------------------------
-- Product to station routing
-- --------------------------------------------------------------------------
CREATE TABLE sales.product_stations (
    id SERIAL PRIMARY KEY,
    company_id INT NOT NULL REFERENCES inventory.companies(id),
    product_id INT NOT NULL REFERENCES inventory.products(id),
    station_id INT NOT NULL REFERENCES sales.command_stations(id),
    active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_product_stations_company_product_station UNIQUE (company_id, product_id, station_id)
);

CREATE INDEX idx_product_stations_company ON sales.product_stations(company_id);
CREATE INDEX idx_product_stations_product ON sales.product_stations(product_id);
CREATE INDEX idx_product_stations_station ON sales.product_stations(station_id);

-- --------------------------------------------------------------------------
-- Tickets
-- --------------------------------------------------------------------------
CREATE TABLE sales.tickets (
    id SERIAL PRIMARY KEY,
    company_id INT NOT NULL REFERENCES inventory.companies(id),
    location_id INT NOT NULL REFERENCES inventory.locations(id),
    ticket_number VARCHAR(50) NOT NULL,
    vendor_id INT REFERENCES sales.vendors(id),
    customer_id INT REFERENCES sales.customers(id),
    service_type VARCHAR(20) NOT NULL DEFAULT 'DINE_IN',
    table_code VARCHAR(50),
    status VARCHAR(20) NOT NULL DEFAULT 'OPEN',
    subtotal DECIMAL(15, 2) NOT NULL DEFAULT 0,
    tax_rate DECIMAL(5, 2) NOT NULL DEFAULT 0,
    tax_amount DECIMAL(15, 2) NOT NULL DEFAULT 0,
    total_amount DECIMAL(15, 2) NOT NULL DEFAULT 0,
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    opened_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    paid_at TIMESTAMP WITH TIME ZONE,
    cancelled_at TIMESTAMP WITH TIME ZONE,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_tickets_company_number UNIQUE (company_id, ticket_number),
    CONSTRAINT ck_ticket_service_type CHECK (service_type IN ('DINE_IN', 'TAKEAWAY', 'DELIVERY')),
    CONSTRAINT ck_ticket_status CHECK (status IN ('OPEN', 'PAID', 'CANCELLED'))
);

CREATE INDEX idx_tickets_company ON sales.tickets(company_id);
CREATE INDEX idx_tickets_location ON sales.tickets(location_id);
CREATE INDEX idx_tickets_status ON sales.tickets(status);
CREATE INDEX idx_tickets_vendor ON sales.tickets(vendor_id);
CREATE INDEX idx_tickets_created ON sales.tickets(created_at);

-- --------------------------------------------------------------------------
-- Ticket items
-- --------------------------------------------------------------------------
CREATE TABLE sales.ticket_items (
    id SERIAL PRIMARY KEY,
    ticket_id INT NOT NULL REFERENCES sales.tickets(id) ON DELETE CASCADE,
    product_id INT NOT NULL REFERENCES inventory.products(id),
    quantity DECIMAL(15, 4) NOT NULL,
    unit_price DECIMAL(15, 2) NOT NULL,
    subtotal DECIMAL(15, 2) GENERATED ALWAYS AS (ROUND(quantity * unit_price, 2)) STORED,
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    CONSTRAINT ck_ticket_items_quantity_positive CHECK (quantity > 0),
    CONSTRAINT ck_ticket_items_unit_price_non_negative CHECK (unit_price >= 0),
    CONSTRAINT ck_ticket_item_status CHECK (status IN ('PENDING', 'IN_COMMAND', 'SERVED', 'CANCELLED'))
);

CREATE INDEX idx_ticket_items_ticket ON sales.ticket_items(ticket_id);
CREATE INDEX idx_ticket_items_product ON sales.ticket_items(product_id);
CREATE INDEX idx_ticket_items_status ON sales.ticket_items(status);

-- --------------------------------------------------------------------------
-- Payments
-- --------------------------------------------------------------------------
CREATE TABLE sales.payments (
    id SERIAL PRIMARY KEY,
    ticket_id INT NOT NULL REFERENCES sales.tickets(id) ON DELETE CASCADE,
    payment_method VARCHAR(50) NOT NULL,
    amount DECIMAL(15, 2) NOT NULL,
    reference VARCHAR(255),
    paid_by VARCHAR(255),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    CONSTRAINT ck_payments_amount_positive CHECK (amount > 0)
);

CREATE INDEX idx_payments_ticket ON sales.payments(ticket_id);
CREATE INDEX idx_payments_method ON sales.payments(payment_method);

-- --------------------------------------------------------------------------
-- Commands
-- --------------------------------------------------------------------------
CREATE TABLE sales.commands (
    id SERIAL PRIMARY KEY,
    company_id INT NOT NULL REFERENCES inventory.companies(id),
    location_id INT NOT NULL REFERENCES inventory.locations(id),
    ticket_id INT NOT NULL REFERENCES sales.tickets(id) ON DELETE CASCADE,
    station_id INT NOT NULL REFERENCES sales.command_stations(id),
    command_number VARCHAR(50) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    is_reorder BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    sent_at TIMESTAMP WITH TIME ZONE,
    ready_at TIMESTAMP WITH TIME ZONE,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_commands_company_number UNIQUE (company_id, command_number),
    CONSTRAINT ck_command_status CHECK (status IN ('PENDING', 'IN_PROGRESS', 'READY', 'CANCELLED'))
);

CREATE INDEX idx_commands_company ON sales.commands(company_id);
CREATE INDEX idx_commands_location ON sales.commands(location_id);
CREATE INDEX idx_commands_ticket ON sales.commands(ticket_id);
CREATE INDEX idx_commands_station ON sales.commands(station_id);
CREATE INDEX idx_commands_status ON sales.commands(status);
CREATE INDEX idx_commands_created ON sales.commands(created_at);

-- --------------------------------------------------------------------------
-- Command items
-- --------------------------------------------------------------------------
CREATE TABLE sales.command_items (
    id SERIAL PRIMARY KEY,
    command_id INT NOT NULL REFERENCES sales.commands(id) ON DELETE CASCADE,
    ticket_item_id INT NOT NULL REFERENCES sales.ticket_items(id) ON DELETE CASCADE,
    product_id INT NOT NULL REFERENCES inventory.products(id),
    quantity DECIMAL(15, 4) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    CONSTRAINT ck_command_items_quantity_positive CHECK (quantity > 0),
    CONSTRAINT ck_command_item_status CHECK (status IN ('PENDING', 'PREPARING', 'READY', 'CANCELLED'))
);

CREATE INDEX idx_command_items_command ON sales.command_items(command_id);
CREATE INDEX idx_command_items_ticket_item ON sales.command_items(ticket_item_id);
CREATE INDEX idx_command_items_product ON sales.command_items(product_id);
CREATE INDEX idx_command_items_status ON sales.command_items(status);

-- ============================================================================
-- SEQUENCES
-- ============================================================================

CREATE SEQUENCE inventory.operation_document_number_seq START WITH 1 INCREMENT BY 1;
CREATE SEQUENCE sales.ticket_number_seq START WITH 1 INCREMENT BY 1;
CREATE SEQUENCE sales.command_number_seq START WITH 1 INCREMENT BY 1;

-- ============================================================================
-- SEED DATA
-- ============================================================================

-- Units of measure
INSERT INTO inventory.units_measure (code, name, abbreviation) VALUES
('KG', 'Kilogramo', 'kg'),
('LT', 'Litro', 'L'),
('UN', 'Unidad', 'un'),
('MTS', 'Metro', 'm'),
('GR', 'Gramo', 'gr'),
('ML', 'Mililitro', 'ml'),
('BOX', 'Caja', 'box'),
('PKG', 'Paquete', 'pkg')
ON CONFLICT (code) DO NOTHING;

-- Movement types
INSERT INTO inventory.movement_types (code, name, description, movement_direction) VALUES
('ENTRADA', 'Entrada', 'Entrada por compra, recepción o ingreso', 'IN'),
('SALIDA', 'Salida', 'Salida por venta, consumo o despacho', 'OUT'),
('DEVOLUCION', 'Devolución', 'Devolución que incrementa stock', 'IN'),
('AJUSTE_POS', 'Ajuste positivo', 'Ajuste de inventario a favor', 'IN'),
('AJUSTE_NEG', 'Ajuste negativo', 'Ajuste de inventario en contra', 'OUT'),
('TRANSFER_IN', 'Transferencia entrada', 'Entrada por transferencia entre almacenes', 'IN'),
('TRANSFER_OUT', 'Transferencia salida', 'Salida por transferencia entre almacenes', 'OUT'),
('MERMA', 'Merma', 'Pérdida por merma', 'OUT'),
('CONTEO_POS', 'Conteo positivo', 'Diferencia positiva en conteo físico', 'IN'),
('CONTEO_NEG', 'Conteo negativo', 'Diferencia negativa en conteo físico', 'OUT')
ON CONFLICT (code) DO NOTHING;

-- Adjustment reasons
INSERT INTO inventory.adjustment_reasons (code, name, description, adjustment_direction) VALUES
('ENTRY_PURCHASE', 'Compra', 'Entrada por compra a proveedor', 'IN'),
('ENTRY_RETURN', 'Devolución de cliente', 'Entrada por devolución', 'IN'),
('ENTRY_CORRECTION', 'Corrección inventario', 'Ajuste positivo', 'IN'),
('EXIT_SALE', 'Venta PDV', 'Salida por venta punto de venta', 'OUT'),
('EXIT_DAMAGE', 'Producto dañado', 'Salida por daño', 'OUT'),
('EXIT_LOSS', 'Pérdida / robo', 'Salida por pérdida o robo', 'OUT'),
('EXIT_CORRECTION', 'Corrección inventario', 'Ajuste negativo', 'OUT'),
('INVENTORY_COUNT', 'Conteo físico', 'Ajuste por diferencia en conteo', 'IN')
ON CONFLICT (code) DO NOTHING;

-- ============================================================================
-- FUNCTIONS
-- ============================================================================

-- --------------------------------------------------------------------------
-- Inventory: refresh stock flag
-- --------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION inventory.refresh_product_stock_flag(
    p_company_id INT,
    p_product_id INT
)
RETURNS VOID AS $$
DECLARE
    v_total_stock DECIMAL(15, 4);
BEGIN
    SELECT COALESCE(SUM(s.quantity), 0)
    INTO v_total_stock
    FROM inventory.stock s
    WHERE s.company_id = p_company_id
      AND s.product_id = p_product_id;

    UPDATE inventory.products
    SET is_out_of_stock = (v_total_stock <= 0),
        updated_at = NOW()
    WHERE company_id = p_company_id
      AND id = p_product_id;
END;
$$ LANGUAGE plpgsql;

-- --------------------------------------------------------------------------
-- Inventory: generate operation document number
-- --------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION inventory.generate_operation_document_number(
    p_company_id INT,
    p_operation_type VARCHAR
)
RETURNS VARCHAR AS $$
DECLARE
    v_prefix VARCHAR(10);
BEGIN
    IF UPPER(p_operation_type) = 'ENTRY' THEN
        v_prefix := 'ENT';
    ELSIF UPPER(p_operation_type) = 'EXIT' THEN
        v_prefix := 'SAL';
    ELSE
        RAISE EXCEPTION 'operation_type inválido: %', p_operation_type;
    END IF;

    RETURN v_prefix || '-' || LPAD(NEXTVAL('inventory.operation_document_number_seq')::TEXT, 6, '0') || '-' || p_company_id;
END;
$$ LANGUAGE plpgsql;

-- --------------------------------------------------------------------------
-- Inventory: apply movement to stock and create kardex movement
-- --------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION inventory.apply_stock_movement(
    p_company_id INT,
    p_location_id INT,
    p_warehouse_id INT,
    p_product_id INT,
    p_movement_type_code VARCHAR,
    p_quantity DECIMAL(15, 4),
    p_reference VARCHAR DEFAULT NULL,
    p_notes TEXT DEFAULT NULL
)
RETURNS BIGINT AS $$
DECLARE
    v_movement_type_id INT;
    v_direction VARCHAR(10);
    v_stock_id INT;
    v_balance_before DECIMAL(15, 4);
    v_balance_after DECIMAL(15, 4);
    v_movement_id BIGINT;
BEGIN
    IF p_quantity IS NULL OR p_quantity <= 0 THEN
        RAISE EXCEPTION 'La cantidad debe ser mayor a cero';
    END IF;

    SELECT id, movement_direction
    INTO v_movement_type_id, v_direction
    FROM inventory.movement_types
    WHERE code = p_movement_type_code
      AND active = TRUE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'No existe movement_type con code=%', p_movement_type_code;
    END IF;

    INSERT INTO inventory.stock (
        company_id, location_id, warehouse_id, product_id, quantity, min_quantity, max_quantity, created_at, updated_at
    )
    VALUES (
        p_company_id, p_location_id, p_warehouse_id, p_product_id, 0, 0, NULL, NOW(), NOW()
    )
    ON CONFLICT (company_id, warehouse_id, product_id)
    DO NOTHING;

    SELECT id, quantity
    INTO v_stock_id, v_balance_before
    FROM inventory.stock
    WHERE company_id = p_company_id
      AND warehouse_id = p_warehouse_id
      AND product_id = p_product_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'No se pudo obtener el stock del producto % en el almacén %', p_product_id, p_warehouse_id;
    END IF;

    IF v_direction = 'IN' THEN
        v_balance_after := v_balance_before + p_quantity;
    ELSE
        IF (v_balance_before - p_quantity) < 0 THEN
            RAISE EXCEPTION 'Stock insuficiente. Disponible=%, solicitado=%', v_balance_before, p_quantity;
        END IF;
        v_balance_after := v_balance_before - p_quantity;
    END IF;

    UPDATE inventory.stock
    SET quantity = v_balance_after,
        updated_at = NOW()
    WHERE id = v_stock_id;

    INSERT INTO inventory.movements (
        company_id,
        location_id,
        warehouse_id,
        product_id,
        movement_type_id,
        quantity,
        balance_before,
        balance_after,
        reference,
        notes,
        created_at
    )
    VALUES (
        p_company_id,
        p_location_id,
        p_warehouse_id,
        p_product_id,
        v_movement_type_id,
        p_quantity,
        v_balance_before,
        v_balance_after,
        p_reference,
        p_notes,
        NOW()
    )
    RETURNING id INTO v_movement_id;

    PERFORM inventory.refresh_product_stock_flag(p_company_id, p_product_id);

    RETURN v_movement_id;
END;
$$ LANGUAGE plpgsql;

-- --------------------------------------------------------------------------
-- Inventory: confirm operation document
-- --------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION inventory.confirm_operation_document(
    p_document_id INT
)
RETURNS VOID AS $$
DECLARE
    v_company_id INT;
    v_location_id INT;
    v_warehouse_id INT;
    v_operation_type VARCHAR(10);
    v_status VARCHAR(20);
    v_document_number VARCHAR(50);
    v_movement_code VARCHAR(50);
    r RECORD;
BEGIN
    SELECT company_id, location_id, warehouse_id, operation_type, status, document_number
    INTO v_company_id, v_location_id, v_warehouse_id, v_operation_type, v_status, v_document_number
    FROM inventory.operation_documents
    WHERE id = p_document_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'No existe el documento %', p_document_id;
    END IF;

    IF v_status = 'CONFIRMED' THEN
        RAISE EXCEPTION 'El documento % ya está confirmado', v_document_number;
    END IF;

    IF v_status = 'CANCELLED' THEN
        RAISE EXCEPTION 'El documento % está cancelado', v_document_number;
    END IF;

    IF v_operation_type = 'ENTRY' THEN
        v_movement_code := 'ENTRADA';
    ELSE
        v_movement_code := 'SALIDA';
    END IF;

    FOR r IN
        SELECT product_id, quantity, notes
        FROM inventory.operation_document_items
        WHERE document_id = p_document_id
        ORDER BY id
    LOOP
        PERFORM inventory.apply_stock_movement(
            v_company_id,
            v_location_id,
            v_warehouse_id,
            r.product_id,
            v_movement_code,
            r.quantity,
            v_document_number,
            r.notes
        );
    END LOOP;

    UPDATE inventory.operation_documents
    SET status = 'CONFIRMED',
        confirmed_at = NOW(),
        updated_at = NOW()
    WHERE id = p_document_id;
END;
$$ LANGUAGE plpgsql;

-- --------------------------------------------------------------------------
-- Sales: generate ticket number
-- --------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION sales.generate_ticket_number(
    p_company_id INT
)
RETURNS VARCHAR AS $$
BEGIN
    RETURN 'T' || LPAD(NEXTVAL('sales.ticket_number_seq')::TEXT, 6, '0') || '-' || p_company_id;
END;
$$ LANGUAGE plpgsql;

-- --------------------------------------------------------------------------
-- Sales: generate command number
-- --------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION sales.generate_command_number(
    p_company_id INT
)
RETURNS VARCHAR AS $$
BEGIN
    RETURN 'CMD' || LPAD(NEXTVAL('sales.command_number_seq')::TEXT, 6, '0') || '-' || p_company_id;
END;
$$ LANGUAGE plpgsql;

-- --------------------------------------------------------------------------
-- Sales: calculate ticket totals
-- --------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION sales.calculate_ticket_totals(
    p_ticket_id INT
)
RETURNS TABLE (
    subtotal DECIMAL(15, 2),
    tax_rate DECIMAL(5, 2),
    tax_amount DECIMAL(15, 2),
    total_amount DECIMAL(15, 2)
) AS $$
DECLARE
    v_tax_rate DECIMAL(5, 2);
BEGIN
    SELECT t.tax_rate
    INTO v_tax_rate
    FROM sales.tickets t
    WHERE t.id = p_ticket_id;

    RETURN QUERY
    SELECT
        COALESCE(SUM(ti.subtotal), 0)::DECIMAL(15, 2) AS subtotal,
        COALESCE(v_tax_rate, 0)::DECIMAL(5, 2) AS tax_rate,
        ROUND(COALESCE(SUM(ti.subtotal), 0) * (COALESCE(v_tax_rate, 0) / 100.0), 2)::DECIMAL(15, 2) AS tax_amount,
        ROUND(COALESCE(SUM(ti.subtotal), 0) * (1 + (COALESCE(v_tax_rate, 0) / 100.0)), 2)::DECIMAL(15, 2) AS total_amount
    FROM sales.ticket_items ti
    WHERE ti.ticket_id = p_ticket_id
      AND ti.status <> 'CANCELLED';
END;
$$ LANGUAGE plpgsql;

-- --------------------------------------------------------------------------
-- Sales: recalculate and persist ticket totals
-- --------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION sales.recalculate_ticket_totals(
    p_ticket_id INT
)
RETURNS VOID AS $$
DECLARE
    v_subtotal DECIMAL(15, 2);
    v_tax_rate DECIMAL(5, 2);
    v_tax_amount DECIMAL(15, 2);
    v_total_amount DECIMAL(15, 2);
BEGIN
    SELECT subtotal, tax_rate, tax_amount, total_amount
    INTO v_subtotal, v_tax_rate, v_tax_amount, v_total_amount
    FROM sales.calculate_ticket_totals(p_ticket_id);

    UPDATE sales.tickets
    SET subtotal = COALESCE(v_subtotal, 0),
        tax_amount = COALESCE(v_tax_amount, 0),
        total_amount = COALESCE(v_total_amount, 0),
        updated_at = NOW()
    WHERE id = p_ticket_id;
END;
$$ LANGUAGE plpgsql;

-- --------------------------------------------------------------------------
-- Sales: ticket items trigger handler
-- --------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION sales.trg_ticket_items_recalc_totals()
RETURNS TRIGGER AS $$
DECLARE
    v_ticket_id INT;
BEGIN
    IF TG_OP = 'DELETE' THEN
        v_ticket_id := OLD.ticket_id;
    ELSE
        v_ticket_id := NEW.ticket_id;
    END IF;

    PERFORM sales.recalculate_ticket_totals(v_ticket_id);

    IF TG_OP = 'DELETE' THEN
        RETURN OLD;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- --------------------------------------------------------------------------
-- Sales: prevent editing paid tickets
-- --------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION sales.prevent_edit_paid_tickets()
RETURNS TRIGGER AS $$
BEGIN
    IF OLD.status = 'PAID' THEN
        RAISE EXCEPTION 'No se pueden editar tickets pagados';
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- TRIGGERS
-- ============================================================================

-- shared.updated_at triggers
CREATE TRIGGER trg_companies_updated_at
BEFORE UPDATE ON inventory.companies
FOR EACH ROW EXECUTE FUNCTION shared.set_updated_at();

CREATE TRIGGER trg_locations_updated_at
BEFORE UPDATE ON inventory.locations
FOR EACH ROW EXECUTE FUNCTION shared.set_updated_at();

CREATE TRIGGER trg_categories_updated_at
BEFORE UPDATE ON inventory.categories
FOR EACH ROW EXECUTE FUNCTION shared.set_updated_at();

CREATE TRIGGER trg_warehouses_updated_at
BEFORE UPDATE ON inventory.warehouses
FOR EACH ROW EXECUTE FUNCTION shared.set_updated_at();

CREATE TRIGGER trg_warehouse_locations_updated_at
BEFORE UPDATE ON inventory.warehouse_locations
FOR EACH ROW EXECUTE FUNCTION shared.set_updated_at();

CREATE TRIGGER trg_products_updated_at
BEFORE UPDATE ON inventory.products
FOR EACH ROW EXECUTE FUNCTION shared.set_updated_at();

CREATE TRIGGER trg_stock_updated_at
BEFORE UPDATE ON inventory.stock
FOR EACH ROW EXECUTE FUNCTION shared.set_updated_at();

CREATE TRIGGER trg_operation_documents_updated_at
BEFORE UPDATE ON inventory.operation_documents
FOR EACH ROW EXECUTE FUNCTION shared.set_updated_at();

CREATE TRIGGER trg_operation_document_items_updated_at
BEFORE UPDATE ON inventory.operation_document_items
FOR EACH ROW EXECUTE FUNCTION shared.set_updated_at();

CREATE TRIGGER trg_sales_settings_updated_at
BEFORE UPDATE ON sales.sales_settings
FOR EACH ROW EXECUTE FUNCTION shared.set_updated_at();

CREATE TRIGGER trg_vendors_updated_at
BEFORE UPDATE ON sales.vendors
FOR EACH ROW EXECUTE FUNCTION shared.set_updated_at();

CREATE TRIGGER trg_customers_updated_at
BEFORE UPDATE ON sales.customers
FOR EACH ROW EXECUTE FUNCTION shared.set_updated_at();

CREATE TRIGGER trg_command_stations_updated_at
BEFORE UPDATE ON sales.command_stations
FOR EACH ROW EXECUTE FUNCTION shared.set_updated_at();

CREATE TRIGGER trg_product_stations_updated_at
BEFORE UPDATE ON sales.product_stations
FOR EACH ROW EXECUTE FUNCTION shared.set_updated_at();

CREATE TRIGGER trg_tickets_updated_at
BEFORE UPDATE ON sales.tickets
FOR EACH ROW EXECUTE FUNCTION shared.set_updated_at();

CREATE TRIGGER trg_ticket_items_updated_at
BEFORE UPDATE ON sales.ticket_items
FOR EACH ROW EXECUTE FUNCTION shared.set_updated_at();

CREATE TRIGGER trg_payments_updated_at
BEFORE UPDATE ON sales.payments
FOR EACH ROW EXECUTE FUNCTION shared.set_updated_at();

CREATE TRIGGER trg_commands_updated_at
BEFORE UPDATE ON sales.commands
FOR EACH ROW EXECUTE FUNCTION shared.set_updated_at();

CREATE TRIGGER trg_command_items_updated_at
BEFORE UPDATE ON sales.command_items
FOR EACH ROW EXECUTE FUNCTION shared.set_updated_at();

-- Prevent edits to paid tickets
CREATE TRIGGER trg_prevent_edit_paid_tickets
BEFORE UPDATE ON sales.tickets
FOR EACH ROW EXECUTE FUNCTION sales.prevent_edit_paid_tickets();

-- Recalculate totals when ticket items change
CREATE TRIGGER trg_ticket_items_recalc_totals_ins
AFTER INSERT ON sales.ticket_items
FOR EACH ROW EXECUTE FUNCTION sales.trg_ticket_items_recalc_totals();

CREATE TRIGGER trg_ticket_items_recalc_totals_upd
AFTER UPDATE ON sales.ticket_items
FOR EACH ROW EXECUTE FUNCTION sales.trg_ticket_items_recalc_totals();

CREATE TRIGGER trg_ticket_items_recalc_totals_del
AFTER DELETE ON sales.ticket_items
FOR EACH ROW EXECUTE FUNCTION sales.trg_ticket_items_recalc_totals();

-- Guard for direct stock negative updates
CREATE OR REPLACE FUNCTION inventory.prevent_negative_stock()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.quantity < 0 THEN
        RAISE EXCEPTION 'El stock no puede quedar en negativo';
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_stock_prevent_negative
BEFORE UPDATE OR INSERT ON inventory.stock
FOR EACH ROW EXECUTE FUNCTION inventory.prevent_negative_stock();

-- Guard: warehouse must belong to the same location
CREATE OR REPLACE FUNCTION inventory.ensure_warehouse_location_match()
RETURNS TRIGGER AS $$
DECLARE
    v_warehouse_company_id INT;
    v_warehouse_location_id INT;
BEGIN
    SELECT w.company_id, w.location_id
    INTO v_warehouse_company_id, v_warehouse_location_id
    FROM inventory.warehouses w
    WHERE w.id = NEW.warehouse_id;

    IF v_warehouse_company_id IS NULL THEN
        RAISE EXCEPTION 'El almacén % no existe', NEW.warehouse_id;
    END IF;

    IF NEW.company_id <> v_warehouse_company_id THEN
        RAISE EXCEPTION 'La company % no coincide con la company del warehouse %', NEW.company_id, NEW.warehouse_id;
    END IF;

    IF NEW.location_id <> v_warehouse_location_id THEN
        RAISE EXCEPTION 'La location % no coincide con la location del warehouse %', NEW.location_id, NEW.warehouse_id;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_stock_warehouse_location_match
BEFORE INSERT OR UPDATE ON inventory.stock
FOR EACH ROW EXECUTE FUNCTION inventory.ensure_warehouse_location_match();

CREATE TRIGGER trg_movements_warehouse_location_match
BEFORE INSERT OR UPDATE ON inventory.movements
FOR EACH ROW EXECUTE FUNCTION inventory.ensure_warehouse_location_match();

CREATE TRIGGER trg_operation_documents_warehouse_location_match
BEFORE INSERT OR UPDATE ON inventory.operation_documents
FOR EACH ROW EXECUTE FUNCTION inventory.ensure_warehouse_location_match();

-- Guard: ticket company and location must match the location tenant
CREATE OR REPLACE FUNCTION sales.ensure_ticket_company_location_match()
RETURNS TRIGGER AS $$
DECLARE
    v_location_company_id INT;
BEGIN
    SELECT l.company_id
    INTO v_location_company_id
    FROM inventory.locations l
    WHERE l.id = NEW.location_id;

    IF v_location_company_id IS NULL THEN
        RAISE EXCEPTION 'La location % no existe', NEW.location_id;
    END IF;

    IF NEW.company_id <> v_location_company_id THEN
        RAISE EXCEPTION 'La company % no coincide con la company de la location %', NEW.company_id, NEW.location_id;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_tickets_company_location_match
BEFORE INSERT OR UPDATE ON sales.tickets
FOR EACH ROW EXECUTE FUNCTION sales.ensure_ticket_company_location_match();

-- Guard: command must belong to the same ticket company/location
CREATE OR REPLACE FUNCTION sales.ensure_command_matches_ticket()
RETURNS TRIGGER AS $$
DECLARE
    v_ticket_company_id INT;
    v_ticket_location_id INT;
BEGIN
    SELECT t.company_id, t.location_id
    INTO v_ticket_company_id, v_ticket_location_id
    FROM sales.tickets t
    WHERE t.id = NEW.ticket_id;

    IF v_ticket_company_id IS NULL THEN
        RAISE EXCEPTION 'El ticket % no existe', NEW.ticket_id;
    END IF;

    IF NEW.company_id <> v_ticket_company_id THEN
        RAISE EXCEPTION 'La company % no coincide con la del ticket %', NEW.company_id, NEW.ticket_id;
    END IF;

    IF NEW.location_id <> v_ticket_location_id THEN
        RAISE EXCEPTION 'La location % no coincide con la del ticket %', NEW.location_id, NEW.ticket_id;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_commands_match_ticket
BEFORE INSERT OR UPDATE ON sales.commands
FOR EACH ROW EXECUTE FUNCTION sales.ensure_command_matches_ticket();

-- Guard: product_stations must remain within the same company
CREATE OR REPLACE FUNCTION sales.ensure_product_station_company_match()
RETURNS TRIGGER AS $$
DECLARE
    v_product_company_id INT;
    v_station_company_id INT;
BEGIN
    SELECT p.company_id INTO v_product_company_id
    FROM inventory.products p
    WHERE p.id = NEW.product_id;

    SELECT cs.company_id INTO v_station_company_id
    FROM sales.command_stations cs
    WHERE cs.id = NEW.station_id;

    IF v_product_company_id IS NULL THEN
        RAISE EXCEPTION 'El producto % no existe', NEW.product_id;
    END IF;

    IF v_station_company_id IS NULL THEN
        RAISE EXCEPTION 'La estación % no existe', NEW.station_id;
    END IF;

    IF NEW.company_id <> v_product_company_id OR NEW.company_id <> v_station_company_id THEN
        RAISE EXCEPTION 'La company % no coincide con producto o estación', NEW.company_id;
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_product_stations_company_match
BEFORE INSERT OR UPDATE ON sales.product_stations
FOR EACH ROW EXECUTE FUNCTION sales.ensure_product_station_company_match();

-- ============================================================================
-- VIEWS
-- ============================================================================

-- --------------------------------------------------------------------------
-- Inventory views
-- --------------------------------------------------------------------------

CREATE OR REPLACE VIEW inventory.v_stock_detail AS
SELECT
    c.id AS company_id,
    c.name AS company_name,
    l.id AS location_id,
    l.name AS location_name,
    w.id AS warehouse_id,
    w.name AS warehouse_name,
    p.id AS product_id,
    p.code AS product_code,
    p.sku,
    p.name AS product_name,
    cat.name AS category_name,
    um.abbreviation AS unit,
    s.quantity,
    s.min_quantity,
    s.max_quantity,
    p.is_out_of_stock,
    CASE
        WHEN p.is_out_of_stock THEN 'OUT_OF_STOCK'
        WHEN s.quantity <= COALESCE(s.min_quantity, 0) THEN 'LOW_STOCK'
        ELSE 'NORMAL'
    END AS stock_status,
    s.last_counted_at,
    s.updated_at
FROM inventory.stock s
JOIN inventory.companies c ON c.id = s.company_id
JOIN inventory.locations l ON l.id = s.location_id
JOIN inventory.warehouses w ON w.id = s.warehouse_id
JOIN inventory.products p ON p.id = s.product_id
LEFT JOIN inventory.categories cat ON cat.id = p.category_id
LEFT JOIN inventory.units_measure um ON um.id = p.unit_measure_id
WHERE p.active = TRUE;

CREATE OR REPLACE VIEW inventory.v_stock_summary AS
SELECT
    s.company_id,
    c.name AS company_name,
    s.location_id,
    l.name AS location_name,
    s.product_id,
    p.code AS product_code,
    p.sku,
    p.name AS product_name,
    SUM(s.quantity) AS total_quantity,
    MIN(s.min_quantity) AS min_quantity,
    MAX(s.max_quantity) AS max_quantity,
    COUNT(DISTINCT s.warehouse_id) AS warehouse_count,
    ROUND(SUM(s.quantity * p.cost), 2) AS total_cost_value,
    CASE
        WHEN MAX(CASE WHEN p.is_out_of_stock THEN 1 ELSE 0 END) = 1 THEN 'OUT_OF_STOCK'
        WHEN SUM(s.quantity) <= COALESCE(MIN(s.min_quantity), 0) THEN 'LOW_STOCK'
        ELSE 'NORMAL'
    END AS stock_status
FROM inventory.stock s
JOIN inventory.companies c ON c.id = s.company_id
JOIN inventory.locations l ON l.id = s.location_id
JOIN inventory.products p ON p.id = s.product_id
WHERE p.active = TRUE
GROUP BY s.company_id, c.name, s.location_id, l.name, s.product_id, p.code, p.sku, p.name;

CREATE OR REPLACE VIEW inventory.v_stock_alerts AS
SELECT *
FROM inventory.v_stock_summary
WHERE stock_status IN ('OUT_OF_STOCK', 'LOW_STOCK');

CREATE OR REPLACE VIEW inventory.v_movements_detail AS
SELECT
    m.id,
    m.created_at,
    m.company_id,
    c.name AS company_name,
    m.location_id,
    l.name AS location_name,
    m.warehouse_id,
    w.name AS warehouse_name,
    m.product_id,
    p.code AS product_code,
    p.sku,
    p.name AS product_name,
    mt.code AS movement_type_code,
    mt.name AS movement_type_name,
    mt.movement_direction,
    m.quantity,
    m.balance_before,
    m.balance_after,
    m.reference,
    m.notes
FROM inventory.movements m
JOIN inventory.companies c ON c.id = m.company_id
JOIN inventory.locations l ON l.id = m.location_id
JOIN inventory.warehouses w ON w.id = m.warehouse_id
JOIN inventory.products p ON p.id = m.product_id
JOIN inventory.movement_types mt ON mt.id = m.movement_type_id
ORDER BY m.created_at DESC;

CREATE OR REPLACE VIEW inventory.v_operation_documents_detail AS
SELECT
    d.id,
    d.company_id,
    c.name AS company_name,
    d.location_id,
    l.name AS location_name,
    d.warehouse_id,
    w.name AS warehouse_name,
    d.document_number,
    d.operation_type,
    d.status,
    d.reference,
    d.notes,
    d.created_at,
    d.confirmed_at,
    COUNT(i.id) AS total_items,
    COALESCE(SUM(i.quantity), 0) AS total_quantity
FROM inventory.operation_documents d
JOIN inventory.companies c ON c.id = d.company_id
JOIN inventory.locations l ON l.id = d.location_id
JOIN inventory.warehouses w ON w.id = d.warehouse_id
LEFT JOIN inventory.operation_document_items i ON i.document_id = d.id
GROUP BY
    d.id, d.company_id, c.name, d.location_id, l.name, d.warehouse_id, w.name,
    d.document_number, d.operation_type, d.status, d.reference, d.notes, d.created_at, d.confirmed_at;

-- --------------------------------------------------------------------------
-- Sales views
-- --------------------------------------------------------------------------

CREATE OR REPLACE VIEW sales.v_daily_sales AS
SELECT
    DATE(t.created_at) AS sale_date,
    t.company_id,
    c.name AS company_name,
    t.location_id,
    l.name AS location_name,
    COUNT(DISTINCT t.id) AS total_tickets,
    COUNT(DISTINCT CASE WHEN t.status = 'PAID' THEN t.id END) AS paid_tickets,
    COUNT(DISTINCT CASE WHEN t.status = 'CANCELLED' THEN t.id END) AS cancelled_tickets,
    SUM(CASE WHEN t.status = 'PAID' THEN t.total_amount ELSE 0 END) AS total_sales,
    CASE
        WHEN COUNT(DISTINCT CASE WHEN t.status = 'PAID' THEN t.id END) > 0
        THEN ROUND(
            SUM(CASE WHEN t.status = 'PAID' THEN t.total_amount ELSE 0 END)
            / COUNT(DISTINCT CASE WHEN t.status = 'PAID' THEN t.id END),
            2
        )
        ELSE 0
    END AS average_ticket
FROM sales.tickets t
JOIN inventory.companies c ON c.id = t.company_id
JOIN inventory.locations l ON l.id = t.location_id
GROUP BY DATE(t.created_at), t.company_id, c.name, t.location_id, l.name;

CREATE OR REPLACE VIEW sales.v_top_products AS
SELECT
    p.id AS product_id,
    p.company_id,
    c.name AS company_name,
    p.code AS product_code,
    p.sku,
    p.name AS product_name,
    SUM(ti.quantity) AS total_quantity,
    SUM(ti.subtotal) AS total_sales
FROM inventory.products p
JOIN inventory.companies c ON c.id = p.company_id
JOIN sales.ticket_items ti ON ti.product_id = p.id
JOIN sales.tickets t ON t.id = ti.ticket_id
WHERE t.status = 'PAID'
  AND p.active = TRUE
GROUP BY p.id, p.company_id, c.name, p.code, p.sku, p.name
ORDER BY total_quantity DESC;

CREATE OR REPLACE VIEW sales.v_command_board AS
SELECT
    c.id AS command_id,
    c.company_id,
    c.location_id,
    c.ticket_id,
    c.station_id,
    cs.code AS station_code,
    cs.name AS station_name,
    cs.station_type,
    c.command_number,
    c.status,
    c.is_reorder,
    c.created_at,
    c.sent_at,
    c.ready_at,
    COUNT(ci.id) AS total_items,
    COUNT(CASE WHEN ci.status <> 'READY' AND ci.status <> 'CANCELLED' THEN 1 END) AS pending_items
FROM sales.commands c
JOIN sales.command_stations cs ON cs.id = c.station_id
LEFT JOIN sales.command_items ci ON ci.command_id = c.id
GROUP BY
    c.id, c.company_id, c.location_id, c.ticket_id, c.station_id,
    cs.code, cs.name, cs.station_type,
    c.command_number, c.status, c.is_reorder, c.created_at, c.sent_at, c.ready_at;

-- ============================================================================
-- AUTOMATIC DEFAULT DATA PER COMPANY
-- ============================================================================

-- Default location per company
INSERT INTO inventory.locations (company_id, code, name, address, active)
SELECT
    c.id,
    'MAIN',
    c.name || ' - Principal',
    c.address,
    TRUE
FROM inventory.companies c
WHERE NOT EXISTS (
    SELECT 1
    FROM inventory.locations l
    WHERE l.company_id = c.id
      AND l.code = 'MAIN'
);

-- Default warehouse per company/location
INSERT INTO inventory.warehouses (company_id, location_id, code, name, description, active)
SELECT
    l.company_id,
    l.id,
    'MAIN',
    'Almacén Principal',
    'Almacén principal de la sucursal',
    TRUE
FROM inventory.locations l
WHERE NOT EXISTS (
    SELECT 1
    FROM inventory.warehouses w
    WHERE w.company_id = l.company_id
      AND w.location_id = l.id
      AND w.code = 'MAIN'
);

-- Default sales settings per company
INSERT INTO sales.sales_settings (company_id, tax_rate, payment_methods, active)
SELECT
    c.id,
    0,
    'CASH,QR,CARD',
    TRUE
FROM inventory.companies c
WHERE NOT EXISTS (
    SELECT 1
    FROM sales.sales_settings ss
    WHERE ss.company_id = c.id
);

-- Default command stations per company
INSERT INTO sales.command_stations (company_id, code, name, station_type, description, active)
SELECT
    c.id,
    'KITCHEN',
    'Cocina',
    'KITCHEN',
    'Estación de cocina',
    TRUE
FROM inventory.companies c
WHERE NOT EXISTS (
    SELECT 1
    FROM sales.command_stations cs
    WHERE cs.company_id = c.id
      AND cs.code = 'KITCHEN'
);

INSERT INTO sales.command_stations (company_id, code, name, station_type, description, active)
SELECT
    c.id,
    'BAR',
    'Bar',
    'BAR',
    'Estación de bar',
    TRUE
FROM inventory.companies c
WHERE NOT EXISTS (
    SELECT 1
    FROM sales.command_stations cs
    WHERE cs.company_id = c.id
      AND cs.code = 'BAR'
);

-- ============================================================================
-- OPTIONAL: SAMPLE COMMENTS
-- ============================================================================
-- SKU significa Stock Keeping Unit:
-- es el identificador interno único del producto para inventario, catálogo y control de stock.
-- En este script se conserva junto con 'code' para que no pierdas separación entre código comercial e identificador logístico.

-- ============================================================================
-- FIN
-- ============================================================================
