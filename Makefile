.PHONY: check demo site infra app product

check demo site:
	./harbor $@

infra app product:
	./harbor check $@
