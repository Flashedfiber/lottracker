--
-- PostgreSQL database dump
--

\restrict wcWPh12rm6gUZ2RTgje4XcnqTmdzeW0iBeZ2eSpN6vLg5yDeAs3QmE9wx77JVOJ

-- Dumped from database version 16.15
-- Dumped by pg_dump version 16.15

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: outbound_entries; Type: TABLE; Schema: public; Owner: lottracker
--

CREATE TABLE public.outbound_entries (
    id text DEFAULT (gen_random_uuid())::text NOT NULL,
    parcel_id text NOT NULL,
    quantity_sold integer NOT NULL,
    sold_date timestamp with time zone DEFAULT now() NOT NULL,
    buyer_ref text,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    voided_at timestamp with time zone,
    CONSTRAINT outbound_entries_quantity_sold_check CHECK ((quantity_sold > 0))
);


ALTER TABLE public.outbound_entries OWNER TO lottracker;

--
-- Name: parcels; Type: TABLE; Schema: public; Owner: lottracker
--

CREATE TABLE public.parcels (
    id text DEFAULT (gen_random_uuid())::text NOT NULL,
    gr_number text NOT NULL,
    item_description text NOT NULL,
    received_date timestamp with time zone DEFAULT now() NOT NULL,
    quantity_in integer NOT NULL,
    quantity_sold integer DEFAULT 0 NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL,
    unit_quantity numeric(10,2),
    quantity_unit text,
    primary_unit text,
    CONSTRAINT parcels_primary_unit_check CHECK ((primary_unit = ANY (ARRAY['meters'::text, 'pieces'::text]))),
    CONSTRAINT parcels_quantity_in_check CHECK ((quantity_in > 0)),
    CONSTRAINT quantity_sold_within_bounds CHECK (((quantity_sold >= 0) AND (quantity_sold <= quantity_in)))
);


ALTER TABLE public.parcels OWNER TO lottracker;

--
-- Name: stock_summary; Type: VIEW; Schema: public; Owner: lottracker
--

CREATE VIEW public.stock_summary AS
 SELECT gr_number,
    item_description,
    received_date,
    quantity_in,
    primary_unit,
    quantity_sold,
    (quantity_in - quantity_sold) AS quantity_remaining,
    unit_quantity,
    quantity_unit,
        CASE
            WHEN ((quantity_in - quantity_sold) > 0) THEN true
            ELSE false
        END AS is_active
   FROM public.parcels
  ORDER BY received_date DESC;


ALTER VIEW public.stock_summary OWNER TO lottracker;

--
-- Data for Name: outbound_entries; Type: TABLE DATA; Schema: public; Owner: lottracker
--

COPY public.outbound_entries (id, parcel_id, quantity_sold, sold_date, buyer_ref, created_at, voided_at) FROM stdin;
5054d570-c15e-4c31-986f-65f2c298258c	58ffe687-00e9-49ce-92d9-c94ace3cbab9	753	2026-08-26 09:35:31.684+00	shanti saree 210	2026-08-26 09:35:31.684+00	\N
ea034ba4-cfde-4dea-b3f0-7b7a40b1f6ec	1a12002b-0865-453e-a994-404ada6156e9	816	2026-08-26 09:54:08.177+00	sv creations 220	2026-08-26 09:54:08.177+00	\N
31958569-6af6-48bc-8ca0-5dad816e6409	58ffe687-00e9-49ce-92d9-c94ace3cbab9	500	2026-08-26 12:10:26.001+00	sv creations 229	2026-08-26 12:10:26.001+00	2026-08-26 12:10:57.46+00
\.


--
-- Data for Name: parcels; Type: TABLE DATA; Schema: public; Owner: lottracker
--

COPY public.parcels (id, gr_number, item_description, received_date, quantity_in, quantity_sold, created_at, unit_quantity, quantity_unit, primary_unit) FROM stdin;
1a12002b-0865-453e-a994-404ada6156e9	4200519	upada	2026-08-21 00:00:00+00	816	816	2026-08-26 09:53:34.497+00	7.00	taka_bale	meters
58ffe687-00e9-49ce-92d9-c94ace3cbab9	133683	chinon chiffon	2026-08-17 00:00:00+00	3862	753	2026-08-26 09:29:59.144+00	40.00	taka_bale	meters
\.


--
-- Name: outbound_entries outbound_entries_pkey; Type: CONSTRAINT; Schema: public; Owner: lottracker
--

ALTER TABLE ONLY public.outbound_entries
    ADD CONSTRAINT outbound_entries_pkey PRIMARY KEY (id);


--
-- Name: parcels parcels_gr_number_key; Type: CONSTRAINT; Schema: public; Owner: lottracker
--

ALTER TABLE ONLY public.parcels
    ADD CONSTRAINT parcels_gr_number_key UNIQUE (gr_number);


--
-- Name: parcels parcels_pkey; Type: CONSTRAINT; Schema: public; Owner: lottracker
--

ALTER TABLE ONLY public.parcels
    ADD CONSTRAINT parcels_pkey PRIMARY KEY (id);


--
-- Name: idx_outbound_parcel; Type: INDEX; Schema: public; Owner: lottracker
--

CREATE INDEX idx_outbound_parcel ON public.outbound_entries USING btree (parcel_id);


--
-- Name: outbound_entries outbound_entries_parcel_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: lottracker
--

ALTER TABLE ONLY public.outbound_entries
    ADD CONSTRAINT outbound_entries_parcel_id_fkey FOREIGN KEY (parcel_id) REFERENCES public.parcels(id);


--
-- PostgreSQL database dump complete
--

\unrestrict wcWPh12rm6gUZ2RTgje4XcnqTmdzeW0iBeZ2eSpN6vLg5yDeAs3QmE9wx77JVOJ

